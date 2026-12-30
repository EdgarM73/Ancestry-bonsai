import { createHash } from 'node:crypto'
import type { Client } from './test-server'

/** Hilfen, mit denen ein Test wie ein KI-Programm auftritt. */
export const aiRedirect = 'http://localhost:3118/callback'
export const aiVerifier = 'v'.repeat(50)
export const aiState = 'geheimer-zustand'

export const register = (aiOrigin: string, redirectUris: unknown = [aiRedirect], name: unknown = 'Testprogramm'): Promise<Response> =>
  fetch(`${aiOrigin}/oauth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_name: name, redirect_uris: redirectUris, token_endpoint_auth_method: 'none' })
  })

export async function newProgram(aiOrigin: string, redirectUris?: string[], name?: string): Promise<string> {
  return ((await (await register(aiOrigin, redirectUris, name)).json()) as { client_id: string }).client_id
}

export const authorizePath = (aiOrigin: string, clientId: string, changes: Record<string, string> = {}): string =>
  `/oauth/authorize?${new URLSearchParams({
    response_type: 'code', client_id: clientId, redirect_uri: aiRedirect, state: aiState, code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(aiVerifier).digest('base64url'), resource: `${aiOrigin}/mcp`, ...changes
  })}`

/** Die Kennung der offenen Anfrage auf der Bestätigungsseite. */
export const requestOn = (page: string): string => page.match(/name="request" value="([\w.-]+)"/)?.[1] ?? ''

export async function confirm(client: Client, path: string, decision = 'allow'): Promise<URL> {
  const page = await (await client.open(path)).text()
  const response = await client.submitForm('/oauth/authorize', { request: requestOn(page), decision })
  const location = response.headers.get('location')
  if (!location) throw new Error(`Keine Rückkehr: ${response.status} ${page}`)
  return new URL(location)
}

export const requestToken = (aiOrigin: string, fields: Record<string, string>): Promise<Response> =>
  fetch(`${aiOrigin}/oauth/token`, { method: 'POST', body: new URLSearchParams(fields) })

export const redeem = (aiOrigin: string, clientId: string, code: string, changes: Record<string, string> = {}): Promise<Response> =>
  requestToken(aiOrigin, {
    grant_type: 'authorization_code', client_id: clientId, code, code_verifier: aiVerifier, redirect_uri: aiRedirect, ...changes
  })

export const renew = (aiOrigin: string, clientId: string, refreshToken: string): Promise<Response> =>
  requestToken(aiOrigin, { grant_type: 'refresh_token', client_id: clientId, refresh_token: refreshToken })

export interface AiConnected {
  clientId: string
  accessToken: string
  refreshToken: string
}

/** Verbindet ein Programm mit dem Konto, das in „client“ angemeldet ist. */
export async function connectAi(aiOrigin: string, client: Client, name?: string): Promise<AiConnected> {
  const clientId = await newProgram(aiOrigin, undefined, name)
  const code = (await confirm(client, authorizePath(aiOrigin, clientId))).searchParams.get('code')!
  const tokens = await (await redeem(aiOrigin, clientId, code)).json() as { access_token: string; refresh_token: string }
  return { clientId, accessToken: tokens.access_token, refreshToken: tokens.refresh_token }
}

export const postMcp = (aiOrigin: string, accessToken: string | undefined, body: unknown, headers: Record<string, string> = {}): Promise<Response> =>
  fetch(`${aiOrigin}/mcp`, {
    method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...headers
    }
  })

export async function callTool(
  aiOrigin: string, accessToken: string, name: string, args: Record<string, unknown>
): Promise<{ isError: boolean; text: string; value: any }> {
  const response = await postMcp(aiOrigin, accessToken, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
  if (!response.ok) throw new Error(`Status ${response.status}`)
  const { result } = await response.json() as { result: { isError?: boolean; content: Array<{ text: string }> } }
  const [{ text }] = result.content
  return { isError: result.isError === true, text, value: result.isError ? undefined : JSON.parse(text) }
}
