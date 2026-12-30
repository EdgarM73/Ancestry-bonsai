import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach } from 'vitest'
import { openDatabase } from './database'
import { checkFixtures } from './sync-fixtures'

const opened: Array<() => void> = []
afterEach(() => { for (const close of opened.splice(0)) close() })

checkFixtures('vom-desktop', () => {
  const folder = mkdtempSync(join(tmpdir(), 'ancestry-pruefdatei-'))
  const database = openDatabase(join(folder, 'baum.sqlite'))
  opened.push(() => {
    database.close()
    rmSync(folder, { recursive: true, force: true })
  })
  return database
})
