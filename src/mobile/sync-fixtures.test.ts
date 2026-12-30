import { expect, it, vi } from 'vitest'
import { asMain } from './backup'
import { MobileBuffer } from './node/buffer'

// Derselbe Ersatz für Node wie im Worker der App.
vi.mock('node:crypto', () => import('./node/crypto'))
vi.mock('node:zlib', () => import('./node/zlib'))
vi.mock('node:util', () => import('./node/util'))
vi.stubGlobal('Buffer', MobileBuffer)

const { checkFixtures } = await import('../main/sync-fixtures')
const { memoryStore } = await import('./test-api')

it('prüft wirklich den Ersatz', async () => {
  expect(Object.keys(await import('node:crypto'))).not.toContain('createCipheriv')
  expect(Buffer).toBe(MobileBuffer)
})

checkFixtures('vom-handy', () => asMain(memoryStore().database))
