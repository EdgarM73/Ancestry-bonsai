import { describe, expect, it } from 'vitest'
import { webLink } from './web-link'

describe('Webadressen', () => {
  it.each([
    ['https://archiv.example.org', 'https://archiv.example.org/'],
    [' HTTP://Archiv.example.org/Findbuch?id=1#a \n', 'http://archiv.example.org/Findbuch?id=1#a']
  ])('%j lässt sich anklicken', (text, link) => expect(webLink(text)).toBe(link))

  it.each([
    undefined, '', 'www.example.org', 'archiv.example.org', '//example.org', 'https:', 'https://', 'https://[', 'https:example.org',
    'javascript:alert(1)', 'JavaScript://example.org/%0aalert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'file:///C:/x',
    'ftp://example.org', 'mailto:a@example.org', 'blob:https://example.org/1', 'https://example.org/a b', 'https://example.org\nhttps://example.com',
    'https://bank.example@example.org/', 'siehe https://example.org'
  ])('%j bleibt Text', (text) => expect(webLink(text)).toBeUndefined())
})
