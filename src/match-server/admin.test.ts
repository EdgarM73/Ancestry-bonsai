import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanUp, Client, oidcEnv, startIssuer, tempFolder, type FakeIssuer } from '../server/test-server'
import { fetchContacts, fetchQuota, parseInvitation } from '../shared/person-match-remote'
import { runCommand } from './command'
import type { RunningService } from './service'

const running: RunningService[] = []
afterEach(async () => {
  for (const service of running.splice(0)) await service.close()
  await cleanUp()
})

/** Die Adressen stehen in den Einstellungen und müssen deshalb vor dem Start feststehen. */
async function freePort(): Promise<number> {
  const probe = createServer()
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const { port } = probe.address() as AddressInfo
  await new Promise((resolve) => probe.close(resolve))
  return port
}

class Browser extends Client {
  async submit(path: string, fields: Record<string, string>, headers: Record<string, string> = {}): Promise<Response> {
    const response = await fetch(this.origin + path, {
      method: 'POST', redirect: 'manual', body: new URLSearchParams(fields),
      headers: { Origin: this.origin, Cookie: this.cookieHeader, ...headers }
    })
    this.keep(response)
    return response
  }

  async formKey(path = '/'): Promise<string> {
    return (await (await this.get(path)).text()).match(/name="formKey" value="([^"]+)"/)![1]
  }
}

interface Setup {
  env: Record<string, string>
  origin: string
  admin: string
  issuer: FakeIssuer
  log: string[]
  browser: Browser
}

async function start(name: 'schluessel' | 'austausch', groups: unknown = ['andere', 'abgleich-verwaltung']): Promise<Setup> {
  const issuer = await startIssuer()
  issuer.claims = { groups }
  const [port, adminPort] = [await freePort(), await freePort()]
  const [origin, admin] = [`http://127.0.0.1:${port}`, `http://127.0.0.1:${adminPort}`]
  const env = {
    ...oidcEnv(issuer, tempFolder()), PORT: String(port), ORIGIN: origin, ADMIN_PORT: String(adminPort), ADMIN_ORIGIN: admin,
    ROLE_ADMIN_GROUP: 'abgleich-verwaltung', PUBLIC_KEY: 'A'.repeat(43)
  }
  const log: string[] = []
  running.push((await runCommand([name], env, (line) => log.push(line)))!)
  return { env, origin, admin, issuer, log, browser: new Browser(admin) }
}

const readCode = (html: string): string => html.match(/<textarea[^>]*>([^<]+)</)![1]

describe('Verwaltungsseite', () => {
  it('stellt nach der Anmeldung Einladungen aus, die der Dienst annimmt, und entfernt sie wieder', async () => {
    const { browser, log } = await start('schluessel')
    expect(await (await browser.get('/')).text()).not.toContain('Jemanden einladen')
    const list = await (await browser.open('/login')).text()
    expect(list).toContain('Frodo')
    expect(list).toContain('Bisher ist niemand eingeladen.')
    expect(list).toContain('Öffentlicher Schlüssel')

    const answer = await browser.submit('/einladen', { name: ' Tante Käthe ', formKey: await browser.formKey() })
    expect(answer.status).toBe(200)
    const html = await answer.text()
    expect(html).not.toContain('Es gibt schon einen Zugang')
    const invitation = parseInvitation(readCode(html))
    expect((await fetchQuota(invitation)).free).toBe(150_000)

    const later = await (await browser.get('/')).text()
    expect(later).toContain('Tante Käthe')
    expect(later).not.toContain(invitation.access)
    expect(log.join('\n')).not.toMatch(/Käthe|Frodo/)
    expect(log.join('\n')).not.toContain(invitation.access)

    const again = await browser.submit('/einladen', { name: 'Tante Käthe', formKey: await browser.formKey() })
    expect(await again.text()).toContain('Es gibt schon einen Zugang')

    expect(await (await browser.get('/entfernen?id=1')).text()).toContain('Tante Käthe')
    // Das Ansehen der Rückfrage löscht noch nichts.
    expect((await fetchQuota(invitation)).free).toBe(150_000)
    const removed = await browser.submit('/entfernen', { id: '1', formKey: await browser.formKey() })
    expect([removed.status, removed.headers.get('location')]).toEqual([303, '/'])
    await expect(fetchQuota(invitation)).rejects.toThrow('Zugang gilt nicht')
    expect((await browser.submit('/entfernen', { id: '1', formKey: await browser.formKey() })).status).toBe(404)
    expect((await browser.get('/entfernen?id=1')).status).toBe(404)
  })

  it('verwaltet auch den Austauschserver', async () => {
    const { browser } = await start('austausch')
    expect(await (await browser.open('/login')).text()).not.toContain('Öffentlicher Schlüssel')
    const html = await (await browser.submit('/einladen', { name: 'Anna', formKey: await browser.formKey() })).text()
    const invitation = parseInvitation(readCode(html))
    expect(invitation.publicKey).toBeUndefined()
    expect(await fetchContacts(invitation)).toEqual([])
    expect(await (await browser.get('/entfernen?id=1')).text()).toContain('sofort gelöscht')
  })

  it.each([[['andere']], [null], [[]], ['abgleich-verwaltung-2']])('lässt Konten mit den Gruppen %j nicht hinein', async (groups) => {
    const { browser } = await start('schluessel', groups)
    const response = await browser.open('/login')
    expect(response.status).toBe(403)
    expect(await response.text()).toContain('darf diesen Dienst nicht verwalten')
    expect(await (await browser.get('/')).text()).not.toContain('Jemanden einladen')
  })

  it('ändert nichts ohne Anmeldung, von fremden Seiten oder mit verbrauchtem Formular', async () => {
    const { browser, admin } = await start('schluessel')
    expect((await browser.submit('/einladen', { name: 'Fremd', formKey: '' })).status).toBe(403)
    await browser.open('/login')
    const formKey = await browser.formKey()
    expect((await browser.submit('/einladen', { name: 'Fremd', formKey }, { Origin: 'https://boese.example' })).status).toBe(403)
    expect((await browser.submit('/einladen', { name: 'Fremd' })).status).toBe(409)
    expect((await new Browser(admin).submit('/einladen', { name: 'Fremd', formKey })).status).toBe(403)
    expect((await browser.submit('/einladen', { name: 'Anna', formKey })).status).toBe(200)
    // So wirkt das Neuladen der Seite mit der Einladung.
    expect((await browser.submit('/einladen', { name: 'Anna', formKey })).status).toBe(409)
    expect((await browser.submit('/einladen', { name: ' ', formKey: await browser.formKey() })).status).toBe(400)
    expect((await browser.submit('/einladen', { name: 'x'.repeat(20_000), formKey: await browser.formKey() })).status).toBe(413)
    expect(await (await browser.get('/')).text()).toContain('Eingeladene (1)')

    const old = browser.copy()
    expect((await browser.submit('/abmelden', { formKey: await browser.formKey() })).status).toBe(303)
    expect(await (await old.get('/')).text()).not.toContain('Jemanden einladen')
  })

  it('gibt Namen nur als Text aus', async () => {
    const { browser, issuer } = await start('schluessel')
    const attack = '<img src=x onerror=alert(1)>"\''
    issuer.claims = { ...issuer.claims, name: attack }
    await browser.open('/login')
    const invited = await browser.submit('/einladen', { name: attack, formKey: await browser.formKey() })
    expect(invited.headers.get('content-security-policy')).toMatch(/default-src 'none'.*script-src 'nonce-/)
    for (const html of [await invited.text(), await (await browser.get('/')).text(), await (await browser.get('/entfernen?id=1')).text()]) {
      expect(html).toContain('&#60;img')
      expect(html).not.toContain('<img')
    }
  })

  it('ist über die Adresse des Dienstes nicht erreichbar und umgekehrt', async () => {
    const { origin, admin } = await start('schluessel')
    expect((await fetch(`${origin}/login`)).status).toBe(403)
    expect((await fetch(`${admin}/v1/kontingent`)).status).toBe(404)
    // Ein Proxy, der einen fremden Namen durchreicht, bekommt nichts zu sehen.
    const status = await new Promise<number>((resolve, reject) => {
      import('node:http').then(({ get }) => get(admin, { headers: { Host: 'aussen.example' } }, (response) => {
        response.resume()
        resolve(response.statusCode!)
      }).on('error', reject))
    })
    expect(status).toBe(404)
  })

  it('startet nur mit Anmeldedienst, Gruppe und eigener Adresse', async () => {
    const issuer = 'https://id.example.org'
    const complete = {
      DATA_DIR: tempFolder(), PORT: '0', ADMIN_PORT: '0', ORIGIN: 'https://a.example.org', ADMIN_ORIGIN: 'https://b.example.org',
      OIDC_ISSUER: issuer, OIDC_CLIENT_ID: 'x', OIDC_CLIENT_SECRET: 'y', ROLE_ADMIN_GROUP: 'z'
    }
    const attempt = (changes: Record<string, string>) => runCommand(['schluessel'], { ...complete, ...changes }, () => {})
    await expect(attempt({ OIDC_ISSUER: '' })).rejects.toThrow('OIDC_ISSUER')
    await expect(attempt({ ROLE_ADMIN_GROUP: '' })).rejects.toThrow('ROLE_ADMIN_GROUP')
    await expect(attempt({ ADMIN_ORIGIN: complete.ORIGIN })).rejects.toThrow('andere Adresse')
    await expect(attempt({ ADMIN_ORIGIN: 'https://b.example.org/x' })).rejects.toThrow('ADMIN_ORIGIN')
    running.push((await attempt({}))!)
  })
})
