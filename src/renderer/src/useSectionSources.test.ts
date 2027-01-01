import { describe, expect, it, vi } from 'vitest'
import type { SettingsSection } from './settings-sections'
import { loadSources, type FetchedSources } from './useSectionSources'

const all: SettingsSection[] = ['sync', 'access', 'accounts', 'guest', 'ai', 'reader', 'export', 'storage']
const guest = { enabled: true } as Exclude<FetchedSources['guest'], 'failed' | undefined>

const asks = () => ({
  storage: vi.fn(async () => ({}) as never), access: vi.fn(async () => []), accounts: vi.fn(async () => []),
  guest: vi.fn(async () => guest), serverAi: vi.fn(async () => null), readers: vi.fn(async () => [])
})

async function load(sections: SettingsSection[], place: 'server' | 'desktop', ask = asks()) {
  const known: Partial<FetchedSources> = {}
  await loadSources(sections, place, (name, value) => Object.assign(known, { [name]: value }), ask)
  return { known, ask }
}

describe('Abfragen der Übersicht', () => {
  it('lässt die anderen Zustände stehen, wenn eine Abfrage scheitert', async () => {
    const ask = asks()
    ask.access.mockRejectedValue(new Error('x'))
    const { known } = await load(all, 'server', ask)
    expect(known).toEqual({ storage: {}, access: 'failed', accounts: [], guest, serverAi: null, readers: [] })
  })

  it('fragt nur nach Bereichen, die es hier gibt', async () => {
    const { known, ask } = await load(['ai'], 'server')
    expect(known).toEqual({ serverAi: null })
    expect(ask.access).not.toHaveBeenCalled()
    expect((await load(['ai', 'storage'], 'desktop')).known).toEqual({ storage: {} })
  })
})
