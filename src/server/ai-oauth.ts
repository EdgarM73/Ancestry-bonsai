import type { IncomingMessage, ServerResponse } from 'node:http'
import type { EventLog } from '../main/event-log'
import type { Account, Accounts } from './accounts'
import { hashToken, randomToken, type AiTokens } from './ai-grants'
import { HttpError, readBody, sendJson } from './http'

export const aiPaths = {
  mcp: '/mcp', resource: '/.well-known/oauth-protected-resource/mcp', server: '/.well-known/oauth-authorization-server',
  register: '/oauth/register', token: '/oauth/token', revoke: '/oauth/revoke', authorize: '/oauth/authorize'
} as const

const [requestMs, codeMs] = [10 * 60 * 1000, 60 * 1000]
const [maxBytes, maxWaiting, maxUris, maxName] = [64 * 1024, 1000, 5, 60]
/** Dorthin kehren Claude im Web und auf dem Handy zurück. */
const claudeUri = 'https://claude.ai/api/mcp/auth_callback'

/** Nur dieser Fehler bringt ein Programm dazu, sich neu anzumelden. */
const unknownProgram = (): Refusal => new Refusal(401, 'invalid_client', 'Dieses Programm ist unbekannt.')

/** Beschreibungen ohne Umlaute und Anführungszeichen: RFC 6749 erlaubt dort nur ASCII. */
class Refusal extends Error {
  constructor(readonly status: number, readonly code: string, description: string) {
    super(description)
  }
}

/** Was ein Programm beantragt hat; gilt für die offene Bestätigung und danach für den Code. */
interface Wish {
  programId: string
  redirectUri: string
  state?: string
  challenge: string
  expires: number
}

interface Waiting extends Wish {
  browser: string
}

function makeRoom<T extends { expires: number }>(entries: Map<string, T>): void {
  for (const [key, { expires }] of entries) {
    if (expires > Date.now() && entries.size < maxWaiting) break
    entries.delete(key)
  }
}

function returnUrl({ redirectUri, state }: Pick<Wish, 'redirectUri' | 'state'>, answer: Record<string, string>): string {
  const url = new URL(redirectUri)
  for (const [name, value] of Object.entries({ ...answer, ...(state === undefined ? {} : { state }) })) url.searchParams.set(name, value)
  return url.href
}

/** Anmeldung der KI-Programme nach OAuth 2.1, siehe docs/Konzept-KI-Zugang-Server.md. */
export class AiOAuth {
  // Beides gilt nur Minuten; nach einem Neustart beginnt man im KI-Programm neu.
  private readonly waitingRequests = new Map<string, Waiting>()
  /** Schlüssel ist die Prüfsumme des Codes. */
  private readonly codes = new Map<string, Wish & { accountId: string }>()

  constructor(private readonly options: {
    origin: string
    aiOrigin: string
    redirectUris: string[]
    accounts: Accounts
    log: EventLog
  }) {}

  /** Nach „Überall abmelden“: Eine schon erteilte Bestätigung soll keine neue Verbindung mehr ergeben. */
  forgetAccount(accountId: string): void {
    for (const [key, code] of this.codes) if (code.accountId === accountId) this.codes.delete(key)
  }

  private get resource(): string {
    return this.options.aiOrigin + aiPaths.mcp
  }

  /** Beantwortet die Pfade unter „aiOrigin“ außer „/mcp“. */
  async answer(request: IncomingMessage, response: ServerResponse, path: string): Promise<void> {
    try {
      const isMetadata = path === aiPaths.resource || path === aiPaths.server
      const allowed = isMetadata ? ['GET', 'HEAD'] : ['POST']
      if (!allowed.includes(request.method ?? '')) {
        response.setHeader('Allow', allowed.join(', '))
        throw new Refusal(405, 'invalid_request', `Nur ${allowed[0]} ist erlaubt.`)
      }
      if (isMetadata) {
        sendJson(response, 200, path === aiPaths.resource ? this.describeResource() : this.describeServer())
        return
      }
      const body = (await readBody(request, maxBytes)).toString('utf8')
      if (path === aiPaths.register) sendJson(response, 201, this.register(body))
      else if (path === aiPaths.token) sendJson(response, 200, this.exchange(new URLSearchParams(body)))
      else {
        const fields = new URLSearchParams(body)
        this.options.accounts.ai.revoke(fields.get('client_id') ?? '', fields.get('token') ?? '')
        sendJson(response, 200, {})
      }
    } catch (error) {
      // Das Programm hat die Verbindung abgebrochen.
      if (response.destroyed) return
      const refusal = error instanceof Refusal ? error
        : error instanceof HttpError ? new Refusal(error.status, 'invalid_request', 'Die Anfrage ist zu gross.')
          : new Refusal(500, 'server_error', 'Auf dem Server ist ein Fehler aufgetreten.')
      if (refusal.status === 500) this.options.log.failure('ai', 'oauth', error)
      if (refusal.status === 413) response.setHeader('Connection', 'close')
      sendJson(response, refusal.status, { error: refusal.code, error_description: refusal.message })
    }
  }

  private describeResource(): unknown {
    return {
      resource: this.resource, authorization_servers: [this.options.aiOrigin], bearer_methods_supported: ['header'],
      resource_name: 'Ancestry Bonsai'
    }
  }

  private describeServer(): unknown {
    const { origin, aiOrigin } = this.options
    return {
      issuer: aiOrigin, authorization_endpoint: origin + aiPaths.authorize, token_endpoint: aiOrigin + aiPaths.token,
      registration_endpoint: aiOrigin + aiPaths.register, revocation_endpoint: aiOrigin + aiPaths.revoke,
      response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'],
      revocation_endpoint_auth_methods_supported: ['none']
    }
  }

  /** Die erlaubte Adresse zum Vergleichen, sonst „undefined“. Programme auf dem eigenen Computer öffnen jedes Mal einen anderen Port. */
  private comparable(uri: string): string | undefined {
    if (uri === claudeUri || this.options.redirectUris.includes(uri)) return uri
    if (!URL.canParse(uri)) return undefined
    const url = new URL(uri)
    if (url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname)
      || url.username || url.password || url.hash) return undefined
    url.port = ''
    return url.href
  }

  private register(body: string): unknown {
    let input: { client_name?: unknown; redirect_uris?: unknown } | null
    try {
      input = JSON.parse(body)
    } catch {
      throw new Refusal(400, 'invalid_client_metadata', 'Die Anfrage ist kein JSON.')
    }
    const uris: unknown[] = Array.isArray(input?.redirect_uris) ? input.redirect_uris : []
    if (uris.length === 0 || uris.length > maxUris || !uris.every((uri) => typeof uri === 'string' && this.comparable(uri))) {
      throw new Refusal(400, 'invalid_redirect_uri', 'Diese Rueckkehradresse ist auf diesem Server nicht erlaubt.')
    }
    // Der Name ist frei wählbar. Steuerzeichen könnten die Leserichtung auf der Bestätigungsseite umkehren.
    const given = typeof input?.client_name === 'string' ? input.client_name.replace(/\p{C}/gu, '').trim() : ''
    const name = [...given].slice(0, maxName).join('') || 'Ohne Namen'
    const program = this.options.accounts.ai.register(name, uris as string[])
    this.options.log.success('ai', 'program-registered')
    return {
      client_id: program.id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name,
      redirect_uris: program.redirectUris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
      token_endpoint_auth_method: 'none'
    }
  }

  private exchange(fields: URLSearchParams): unknown {
    const { accounts, log } = this.options
    const program = accounts.ai.findProgram(fields.get('client_id') ?? '')
    if (!program) throw unknownProgram()
    if (fields.has('resource') && fields.get('resource') !== this.resource) {
      throw new Refusal(400, 'invalid_target', 'Diese Adresse gehoert nicht zu diesem Server.')
    }
    switch (fields.get('grant_type')) {
      case 'authorization_code': {
        const tokens = this.redeem(program.id, fields)
        log.success('ai', 'connected')
        return this.describeTokens(tokens)
      }
      case 'refresh_token': {
        const tokens = accounts.ai.refresh(program.id, fields.get('refresh_token') ?? '')
        if (tokens === 'reused') {
          log.failure('ai', 'refresh-reused', new Error('Eine ersetzte Erneuerung kam wieder, die Verbindung ist getrennt.'))
        }
        // Mit der letzten Verbindung verschwindet auch das Programm.
        if (!accounts.ai.findProgram(program.id)) throw unknownProgram()
        if (typeof tokens === 'string') throw new Refusal(400, 'invalid_grant', 'Diese Erneuerung gilt nicht mehr.')
        log.success('ai', 'refreshed')
        return this.describeTokens(tokens)
      }
      default: throw new Refusal(400, 'unsupported_grant_type', 'Diese Art der Anmeldung gibt es nicht.')
    }
  }

  private redeem(programId: string, fields: URLSearchParams): AiTokens {
    const key = hashToken(fields.get('code') ?? '')
    const code = this.codes.get(key)
    this.codes.delete(key)
    const { accounts } = this.options
    if (!code || code.expires <= Date.now() || code.programId !== programId || code.redirectUri !== fields.get('redirect_uri')
      || hashToken(fields.get('code_verifier') ?? '', 'base64url') !== code.challenge || !accounts.currentRole(code.accountId)) {
      throw new Refusal(400, 'invalid_grant', 'Dieser Code gilt nicht.')
    }
    return accounts.ai.connect(programId, code.accountId)
  }

  private describeTokens({ accessToken, refreshToken, expiresIn }: AiTokens): unknown {
    return { access_token: accessToken, token_type: 'Bearer', expires_in: expiresIn, refresh_token: refreshToken }
  }

  /** Prüft, was ein Programm beantragt, und merkt es sich für diesen Browser. „problem“ heißt: nirgendwohin weiterleiten. */
  begin(query: URLSearchParams, browser: string): { redirect: string } | { problem: string } | { id: string } {
    const program = this.options.accounts.ai.findProgram(query.get('client_id') ?? '')
    if (!program) return { problem: 'Dieses Programm ist hier nicht angemeldet. Bitte entfernen Sie die Verbindung im KI-Programm und legen Sie sie dort neu an.' }
    const redirectUri = query.get('redirect_uri') ?? ''
    const target = this.comparable(redirectUri)
    if (!target || !program.redirectUris.some((uri) => this.comparable(uri) === target)) {
      return { problem: 'Die Rückkehradresse gehört nicht zu diesem Programm.' }
    }
    const back = { redirectUri, state: query.get('state') ?? undefined }
    const challenge = query.get('code_challenge') ?? ''
    const error = query.get('response_type') !== 'code' ? 'unsupported_response_type'
      : query.get('code_challenge_method') !== 'S256' || !/^[\w-]{43}$/.test(challenge) ? 'invalid_request'
        : query.has('resource') && query.get('resource') !== this.resource ? 'invalid_target' : undefined
    if (error) return { redirect: returnUrl(back, { error }) }
    makeRoom(this.waitingRequests)
    const id = randomToken()
    this.waitingRequests.set(id, { programId: program.id, ...back, challenge, browser, expires: Date.now() + requestMs })
    return { id }
  }

  private find(id: string, browser: string | undefined): Waiting | undefined {
    const entry = this.waitingRequests.get(id)
    return entry && entry.browser === browser && entry.expires > Date.now() ? entry : undefined
  }

  /** Die jüngste offene Anfrage dieses Browsers. */
  waiting(browser: string | undefined): string | undefined {
    return [...this.waitingRequests.keys()].reverse().find((id) => this.find(id, browser))
  }

  /** Was die Seite zeigt, oder „undefined“, wenn die Anfrage nicht mehr gilt. */
  describe(id: string, browser: string | undefined): { program: string; returnTo: URL } | undefined {
    const entry = this.find(id, browser)
    const program = entry && this.options.accounts.ai.findProgram(entry.programId)
    return program && { program: program.name, returnTo: new URL(entry.redirectUri) }
  }

  /**
   * Liefert die Adresse, zu der der Browser zurückkehrt. „shownTo“ ist das Konto, das die Seite nannte: Ein zweiter Tab kann
   * inzwischen ein anderes angemeldet haben.
   */
  decide(id: string, browser: string | undefined, account: Account, shownTo: string, allowed: boolean): string | undefined {
    const entry = this.find(id, browser)
    if (!entry || shownTo !== account.id) return undefined
    this.waitingRequests.delete(id)
    if (!allowed) return returnUrl(entry, { error: 'access_denied' })
    makeRoom(this.codes)
    const code = randomToken()
    const { programId, redirectUri, challenge } = entry
    this.codes.set(hashToken(code), { programId, redirectUri, challenge, accountId: account.id, expires: Date.now() + codeMs })
    return returnUrl(entry, { code })
  }
}
