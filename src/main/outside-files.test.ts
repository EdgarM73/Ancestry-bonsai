import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { confirmFiles, describeOutsideFiles, findOutsideFiles, readConfirmedFiles } from './outside-files'

let root = ''
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'ancestry-outside-test-')) })
afterEach(() => rmSync(root, { recursive: true, force: true }))
const write = (...parts: string[]): string => {
  const path = join(root, ...parts)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, 'x')
  return path
}

it('nennt nur gefundene Dateien außerhalb des Medienordners, nach der Bestätigung nicht noch einmal', async () => {
  const secret = write('privat', 'geheim.txt')
  const media = [
    { id: 'innen', file: write('bilder', 'a.jpg') }, { id: 'relativ', file: 'a.jpg' },
    { id: 'fremd', file: secret }, { id: 'nachbar', file: write('bilder-alt', 'b.jpg') }, { id: 'fehlt', file: join(root, 'weg.jpg') }
  ]
  const places = { folder: join(root, 'bilder') }
  const list = join(root, 'bestaetigt.json')
  const outside = await findOutsideFiles(media, places, readConfirmedFiles(list))
  expect(outside.map(({ mediaId }) => mediaId)).toEqual(['fremd', 'nachbar'])

  confirmFiles(list, [secret])
  expect((await findOutsideFiles(media, places, readConfirmedFiles(list))).map(({ mediaId }) => mediaId)).toEqual(['nachbar'])
})

it('fragt bei einer unlesbaren Liste wieder und scheitert nicht an einem unbeschreibbaren Ort', () => {
  expect(readConfirmedFiles(write('kaputt.json')).size).toBe(0)
  expect(() => confirmFiles(join(root, 'fehlt', 'liste.json'), ['a'])).not.toThrow()
})

it('stellt in einer langen Liste voran, was kein Bild ist', () => {
  const files = [...Array.from({ length: 20 }, (_, index) => `C:\\b\\${index}.jpg`), 'C:\\geheim.txt']
    .map((path) => ({ mediaId: path, path }))
  const lines = describeOutsideFiles(files).split('\n')
  expect(lines[0]).toBe('C:\\geheim.txt')
  expect(lines.at(-1)).toBe('… und 9 weitere')
})
