import { createHash, randomBytes } from 'node:crypto'
import type { OidcConfig } from './config'

const flowMs = 10 * 60 * 1000
const maxFlows = 1000

export const callbackPath = '/login/oidc/callback'

interface Discovery {
  issuer: string
  authorization_endpoint: string
  token_endpoint: string
  userinfo_endpoint?: string
}

export interface Identity {
  subject: string
  name: string
  /** Nur gefüllt, wenn Rollen eingestellt sind; fehlt, wenn der Anmeldedienst keine Gruppen nennt. */
  groups?: string[]
}

const random = (): string => randomBytes(32).toString('base64url')
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : undefined
const groupsOf = (claims: Record<string, unknown>): string[] | undefined => {
  const value = claims['groups']
  if (typeof value === 'string') return [value]
  return Array.isArray(value) ? value.filter((entry) => typeof entry === 'string') : undefined
}
const nameOf = (claims: Record<string, unknown>): string | undefined =>
  text(claims['name']) ?? text(claims['preferred_username'])

async function fetchJson(url: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const response = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`Der Anmeldedienst antwortet mit Status ${response.status}.`)
  const body: unknown = await response.json()
  if (typeof body !== 'object' || body === null) throw new Error('Der Anmeldedienst antwortet unverständlich.')
  return body as Record<string, unknown>
}

/**
 * Anmeldung mit OpenID Connect, etwa über Pocket ID: Authorization Code Flow mit PKCE. Das ID-Token holt der
 * Server selbst über TLS beim Anbieter ab; seine Herkunft steht damit fest (OpenID Connect Core 3.1.3.7).
 */
export class OidcLogin {
  private discovery?: Promise<Discovery>
  private readonly flows = new Map<string, { nonce: string; verifier: string; expires: number }>()

  constructor(private readonly config: OidcConfig, private readonly origin: string) {}

  private discover(): Promise<Discovery> {
    this.discovery ??= fetchJson(`${this.config.issuer}/.well-known/openid-configuration`).then((body) => {
      const found = body as unknown as Discovery
      if (found.issuer?.replace(/\/+$/, '') !== this.config.issuer) {
        throw new Error('Der Anmeldedienst nennt einen anderen Aussteller als eingestellt.')
      }
      if (!found.authorization_endpoint || !found.token_endpoint) {
        throw new Error('Die Angaben des Anmeldedienstes sind unvollständig.')
      }
      return found
    }).catch((error) => {
      // Ein Ausfall darf nicht bis zum Neustart nachwirken.
      this.discovery = undefined
      throw error
    })
    return this.discovery
  }

  /** Liefert die Adresse beim Anbieter; „state“ gehört in ein Cookie, damit nur dieser Browser zurückkehren kann. */
  async start(): Promise<{ url: string; state: string }> {
    const { authorization_endpoint: endpoint } = await this.discover()
    const [state, nonce, verifier] = [random(), random(), random()]
    for (const [key, flow] of this.flows) {
      if (flow.expires > Date.now() && this.flows.size < maxFlows) break
      this.flows.delete(key)
    }
    this.flows.set(state, { nonce, verifier, expires: Date.now() + flowMs })
    const url = new URL(endpoint)
    for (const [name, value] of Object.entries({
      response_type: 'code',
      client_id: this.config.clientId,
      redirect_uri: this.origin + callbackPath,
      scope: this.config.scopes,
      state,
      nonce,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256'
    })) url.searchParams.set(name, value)
    return { url: url.href, state }
  }

  /** Löst den Code ein und prüft das Token. */
  async finish(query: URLSearchParams, cookieState: string | undefined): Promise<Identity> {
    const state = query.get('state')
    const flow = state && state === cookieState ? this.flows.get(state) : undefined
    if (!state || !flow) throw new Error('Die Anmeldung gehört nicht zu diesem Browser oder ist abgelaufen.')
    this.flows.delete(state)
    if (flow.expires <= Date.now()) throw new Error('Die Anmeldung ist abgelaufen.')
    const code = query.get('code')
    if (query.has('error') || !code) throw new Error('Der Anmeldedienst hat die Anmeldung abgelehnt.')

    const discovery = await this.discover()
    const { clientId, clientSecret } = this.config
    const credentials = [clientId, clientSecret].map(encodeURIComponent).join(':')
    const token = await fetchJson(discovery.token_endpoint, {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: `Basic ${Buffer.from(credentials).toString('base64')}` },
      body: new URLSearchParams({
        grant_type: 'authorization_code', code, redirect_uri: this.origin + callbackPath, code_verifier: flow.verifier
      })
    })
    const claims = this.checkToken(token['id_token'], discovery.issuer, flow.nonce)
    const subject = text(claims['sub'])
    if (!subject) throw new Error('Dem Token fehlt die Kennung.')
    const wantsGroups = this.config.roles !== undefined
    let [name, groups] = [nameOf(claims), wantsGroups ? groupsOf(claims) : undefined]
    if (!name || (wantsGroups && !groups)) {
      const info = await this.readUserInfo(subject, discovery, token['access_token'])
      name ??= nameOf(info)
      if (wantsGroups) groups ??= groupsOf(info)
    }
    return { subject, name: name ?? 'Ohne Namen', ...(groups ? { groups } : {}) }
  }

  private checkToken(token: unknown, issuer: string, nonce: string): Record<string, unknown> {
    const payload = typeof token === 'string' ? token.split('.')[1] : undefined
    if (!payload) throw new Error('Der Anmeldedienst hat kein Token geliefert.')
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>
    const audience = [claims['aud']].flat()
    if (claims['iss'] !== issuer) throw new Error('Das Token stammt von einem anderen Aussteller.')
    if (!audience.includes(this.config.clientId)
      || (audience.length > 1 && claims['azp'] !== this.config.clientId)) {
      throw new Error('Das Token gilt für eine andere Anwendung.')
    }
    if (typeof claims['exp'] !== 'number' || claims['exp'] < Date.now() / 1000 - 60) {
      throw new Error('Das Token ist abgelaufen.')
    }
    if (claims['nonce'] !== nonce) throw new Error('Das Token gehört zu einer anderen Anmeldung.')
    return claims
  }

  /** Nicht jeder Anbieter nennt Name und Gruppen im Token. */
  private async readUserInfo(
    subject: string, discovery: Discovery, accessToken: unknown
  ): Promise<Record<string, unknown>> {
    if (!discovery.userinfo_endpoint || typeof accessToken !== 'string') return {}
    const info = await fetchJson(discovery.userinfo_endpoint, { headers: { Authorization: `Bearer ${accessToken}` } })
    return info['sub'] === subject ? info : {}
  }
}
