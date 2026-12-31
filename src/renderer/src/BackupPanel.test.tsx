import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { BackupResult } from './BackupPanel'

it.each([[2, true], [0, false]])('nennt weggelassene Dateien nur, wenn es welche gibt: %i', (leftOut, shown) => {
  const report = { fileName: 'a.abk', people: 1, createdAt: 'heute', sha256: '', pictures: { saved: 1, missing: [], leftOut } }
  expect(renderToStaticMarkup(<BackupResult report={report} />).includes('nicht mitgesichert')).toBe(shown)
})
