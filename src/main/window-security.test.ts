import { describe, expect, it } from 'vitest'
import { isAppUrl } from './window-security'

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
})
