import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Media, MediaLink, Portrait } from '../../shared/types'
import { MediaOfOwner } from './Media'
import { MediaContext } from './media-context'
import { EditingContext } from './permissions'
import { PersonPortrait } from './PortraitDialog'
import { PersonCardText } from './FamilyTree'
import { loadPortraits, portraitFrom, unlinkWithPortrait, readPortraitSwitch, storePortraitSwitch } from './usePortraits'
import { defaultSettings } from '../../shared/settings'
import { PrintPage, WithheldPortraits } from './PrintPage'
import { SheetTree, treeContent } from './PrintSheets'
import { layoutFamilyTree, portraitCardWidth } from './tree-layout'

const attack = '<img src=x onerror=alert(1)>'
const picture: Media = { id: 'm', title: 'Hochzeitsbild', file: 'bild.JPG' }
const document: Media = { id: 'd', title: 'Urkunde', file: 'urkunde.pdf', format: 'application/pdf' }
const links: MediaLink[] = [{ id: 'l1', mediaId: 'm', personId: 'p' }, { id: 'l2', mediaId: 'd', personId: 'p' }]
const records = { media: [picture, document], links }
const none = (): void => undefined
const later = async (): Promise<void> => undefined
const data = { records, people: [], relationships: [], onOpenPerson: none, onChanged: later, onError: none }
const portrait: Portrait = { id: 'x', personId: 'p', mediaId: 'm', x: 0, y: 0, size: 1, url: 'data:image/jpeg;base64,/9j/2Q==' }

const ofPerson = (owner: { personId: string } | { relationshipId: string } = { personId: 'p' }): ReactNode => (
  <MediaContext value={data}>
    <MediaOfOwner owner={owner} links={links} records={records} initiallyOpen onChanged={later} onError={none} />
  </MediaContext>
)

describe('Als Porträt verwenden', () => {
  it('steht bei jedem Bild einer Person, nicht bei anderen Dateien', () => {
    const markup = renderToStaticMarkup(ofPerson())
    expect(markup.match(/>Als Porträt verwenden</g)).toHaveLength(1)
    expect(markup).toContain('aria-label="Hochzeitsbild als Porträt verwenden"')
  })

  it('fehlt bei „Ansehen“, bei Partnerschaften und ohne Bestand', () => {
    for (const page of [
      <EditingContext value={false}>{ofPerson()}</EditingContext>,
      ofPerson({ relationshipId: 'r' }),
      <MediaOfOwner owner={{ personId: 'p' }} links={links} records={records} initiallyOpen onChanged={later} onError={none} />
    ]) expect(renderToStaticMarkup(page)).not.toContain('Porträt')
  })
})

describe('Porträt beim Namen', () => {
  it('zeigt das Bild und für Bearbeitende das Entfernen', () => {
    const head = <PersonPortrait portrait={portrait} name={attack} onRemove={none} />
    const markup = renderToStaticMarkup(head)
    expect(markup).toContain('src="data:image/jpeg;base64,/9j/2Q=="')
    expect(markup).toContain('Porträt entfernen')
    expect(markup).not.toContain(attack)
    expect(renderToStaticMarkup(<EditingContext value={false}>{head}</EditingContext>)).not.toContain('entfernen')
  })
})

describe('Porträts laden', () => {
  afterEach(() => vi.unstubAllGlobals())
  const ids = Array.from({ length: 120 }, (_, index) => `p${index}`)

  it('fragt in Paketen zu 50 und jede Person nur einmal', async () => {
    const list = vi.fn(async (asked: string[]) => asked.filter((id) => id === 'p7' || id === 'p119')
      .map((personId) => ({ ...portrait, personId })))
    const cache = new Map<string, Promise<Portrait | undefined>>()
    const first = await loadPortraits(ids, cache, list)
    expect([...first.keys()]).toEqual(['p7', 'p119'])
    expect(list.mock.calls.map(([asked]) => asked.length)).toEqual([50, 50, 20])
    expect((await loadPortraits(['p7', 'neu'], cache, list)).has('p7')).toBe(true)
    expect(list.mock.calls.at(-1)![0]).toEqual(['neu'])
  })

  it('versucht es nach einem Fehler erneut', async () => {
    const cache = new Map<string, Promise<Portrait | undefined>>()
    await expect(loadPortraits(['p'], cache, async () => { throw new Error('weg') })).rejects.toThrow('weg')
    expect((await loadPortraits(['p'], cache, async () => [portrait])).get('p')).toEqual(portrait)
  })

  it('findet das Porträt, das aus einem bestimmten Bild stammt', async () => {
    vi.stubGlobal('window', { api: { listPortraits: async () => [portrait] } })
    expect(await portraitFrom('p', 'm')).toEqual(portrait)
    expect(await portraitFrom('p', 'anderes')).toBeUndefined()
  })
})

describe('Karte im Stammbaum', () => {
  const person = { id: 'p', firstName: attack, lastName: 'Test', birthDate: '1900' }

  it('zeigt das Porträt neben dem Namen, ohne Porträt nur den Text', () => {
    const markup = renderToStaticMarkup(<PersonCardText person={person} portrait={portrait} />)
    expect(markup).toMatch(/^<img[^>]*alt=""[^>]*src="data:image\/jpeg|^<img[^>]*src="data:image\/jpeg[^>]*alt=""/)
    expect(markup).toContain('class="card-text"')
    expect(markup).not.toContain(attack)
    expect(renderToStaticMarkup(<PersonCardText person={person} />)).toMatch(/^<strong>/)
  })
})

describe('Schalter „Porträts“', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('ist ab Werk an und wird je Gerät gemerkt', () => {
    const stored = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value) })
    expect(readPortraitSwitch()).toBe(true)
    storePortraitSwitch(false)
    expect(readPortraitSwitch()).toBe(false)
    storePortraitSwitch(true)
    expect(readPortraitSwitch()).toBe(true)
  })

  it('bleibt an, wenn das Gerät nichts speichern kann', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('gesperrt') }, setItem: () => { throw new Error('gesperrt') } })
    expect(readPortraitSwitch()).toBe(true)
    expect(() => storePortraitSwitch(false)).not.toThrow()
  })
})

describe('Porträts im Druck', () => {
  const persons = [{ id: 'p', firstName: 'Anna', lastName: 'Test' }, { id: 'q', firstName: 'Bert', lastName: 'Test' }]
  const layout = layoutFamilyTree(persons, [], portraitCardWidth)
  const draw = (portraits: Map<string, Portrait>): string => renderToStaticMarkup(
    <svg><SheetTree layout={layout} part={{ x: 0, y: 0, width: 2000, height: 2000 }} portraits={portraits} /></svg>)

  it('stehen auf den Karten, die so breit gedruckt werden wie angeordnet', () => {
    const markup = draw(new Map([['p', portrait]]))
    expect(markup.match(/<img/g)).toHaveLength(1)
    expect(markup.match(/width="206"/g)).toHaveLength(2)
    expect(markup).toContain('class="print-card with-portrait"')
    expect(treeContent(layout)[0].width).toBe(206)
    expect(draw(new Map())).not.toContain('<img')
  })
})

describe('Zuordnung entfernen', () => {
  afterEach(() => vi.unstubAllGlobals())
  const stub = (answer: boolean) => {
    const calls: string[] = []
    vi.stubGlobal('window', {
      confirm: (question: string) => { calls.push(question); return answer },
      api: {
        listPortraits: async () => [portrait],
        unlinkMedia: async (id: string) => { calls.push(`unlink ${id}`) },
        deletePortrait: async (id: string) => { calls.push(`delete ${id}`) }
      }
    })
    return calls
  }

  it('nimmt das Porträt aus diesem Bild mit und sagt es vorher', async () => {
    const calls = stub(true)
    expect(await unlinkWithPortrait('p', 'm', ['l1', 'l2'], 'Entfernen?')).toBe(true)
    expect(calls).toEqual(['Entfernen? Auch das Porträt aus diesem Bild wird entfernt.', 'unlink l1', 'unlink l2', 'delete x'])
  })

  it('lässt Porträts anderer Bilder und ohne Person in Ruhe', async () => {
    for (const [person, medium] of [['p', 'anderes'], [undefined, 'm']] as const) {
      const calls = stub(true)
      await unlinkWithPortrait(person, medium, ['l1'], 'Entfernen?')
      expect(calls).toEqual(['Entfernen?', 'unlink l1'])
    }
  })

  it('tut nach „Abbrechen“ nichts', async () => {
    const calls = stub(false)
    expect(await unlinkWithPortrait('p', 'm', ['l1'], 'Entfernen?')).toBe(false)
    expect(calls).toHaveLength(1)
  })
})

describe('Druckseite mit Porträts', () => {
  it('lässt erst drucken, wenn die Porträts geladen sind', () => {
    const page = (
      <MediaContext value={data}>
        <PrintPage people={[{ id: 'p', firstName: 'Anna', lastName: 'Test' }]} relationships={[]}
          tree={{ mode: 'all', steps: 0, collapsedRootId: null }} selectedPersonId={null} settings={defaultSettings}
          privateMedia={new Set()} onStatus={none} />
      </MediaContext>
    )
    const markup = renderToStaticMarkup(page)
    expect(markup).toContain('Porträts werden geladen')
    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>Drucken<\/button>/)
  })

  it('nennt die Porträts, die wegen privater Personen fehlen', () => {
    expect(renderToStaticMarkup(<WithheldPortraits count={0} />)).toBe('')
    expect(renderToStaticMarkup(<WithheldPortraits count={1} />)).toContain('1 Porträt fehlt im Ausdruck')
    expect(renderToStaticMarkup(<WithheldPortraits count={3} />)).toContain('3 Porträts fehlen im Ausdruck')
  })
})
