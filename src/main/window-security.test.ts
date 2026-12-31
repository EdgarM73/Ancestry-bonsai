import type { WebContents } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import { isAppUrl, protectWindow } from './window-security'

describe('Fensterschutz', () => {
  const file = 'file:///C:/Programme/Ancestry%20Bonsai/index.html'

  it.each([
    [file, file, true],
    [`${file}#oben`, file, true],
    ['file:///C:/Users/test/Downloads/fremd.html', file, false],
    ['file://server/Programme/Ancestry%20Bonsai/index.html', file, false],
    ['https://example.com/', file, false],
    ['http://localhost:5173/seite', 'http://localhost:5173/', true],
    ['http://localhost:5174/', 'http://localhost:5173/', false],
    ['http://localhost:5173.example.com/', 'http://localhost:5173/', false],
    ['kein link', file, false]
  ])('%s', (target, appUrl, expected) => expect(isAppUrl(target, appUrl)).toBe(expected))

  it('öffnet nie ein eigenes Fenster und gibt nur geprüfte Webadressen weiter', () => {
    let answer: (details: { url: string }) => unknown = () => undefined
    const session = { setPermissionRequestHandler: vi.fn(), setPermissionCheckHandler: vi.fn() }
    const contents = { on: vi.fn(), session, setWindowOpenHandler: (handler: typeof answer) => { answer = handler } }
    const openLink = vi.fn()
    protectWindow(contents as unknown as WebContents, file, openLink)
    for (const url of ['https://archiv.example.org/a', file, 'file:///C:/Windows/System32/calc.exe', 'javascript:alert(1)', 'ms-settings:']) {
      expect(answer({ url }), url).toEqual({ action: 'deny' })
    }
    expect(openLink.mock.calls).toEqual([['https://archiv.example.org/a']])
  })
})
