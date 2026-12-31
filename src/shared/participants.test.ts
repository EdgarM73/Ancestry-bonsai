import { describe, expect, it } from 'vitest'
import {
  eventKey, involvementsOf, occasionOf, roleName, suggestedRole, takesParticipants
} from './participants'
import { displayName } from './person-name'
import type { Participant, Person, Relationship } from './types'

const person = (id: string, more: Partial<Person> = {}): Person => ({ id, firstName: id, lastName: 'Beispiel', ...more })
const entry = (more: Partial<Participant>): Participant =>
  ({ id: 'x', fact: 'birth', role: 'witness', participantId: 'Anna', ...more } as Participant)

describe('Rolle', () => {
  it('richtet sich nach dem Geschlecht und nennt sonst beide Formen', () => {
    expect(roleName({ role: 'godparent' }, 'F')).toBe('Patin')
    expect(roleName({ role: 'godparent' }, 'M')).toBe('Pate')
    expect(roleName({ role: 'best_man' }, 'X')).toBe('Trauzeuge oder Trauzeugin')
    expect(roleName({ role: 'clergy' }, undefined)).toBe('Geistlicher oder Geistliche')
    expect(roleName({ role: 'informant' }, 'F')).toBe('Meldende Person')
  })

  it('behält eigenen Text und Wortlaut', () => {
    expect(roleName({ role: 'other', roleText: 'Hebamme' }, 'F')).toBe('Hebamme')
    expect(roleName({ role: 'godparent', roleText: 'Taufpate' }, 'F')).toBe('Taufpate')
    expect(roleName({ role: 'other' }, 'F')).toBe('Beteiligt')
  })

  it('wird passend zum Ereignis vorgeschlagen', () => {
    expect(suggestedRole('event', 'BAPM')).toBe('godparent')
    expect(suggestedRole('event', 'CONF')).toBe('godparent')
    expect(suggestedRole('marriage')).toBe('best_man')
    expect(suggestedRole('event', 'MARR')).toBe('best_man')
    expect(suggestedRole('birth')).toBe('informant')
    expect(suggestedRole('event', 'DEAT')).toBe('informant')
    expect(suggestedRole('divorce')).toBe('witness')
    expect(suggestedRole('event', 'CENS')).toBe('witness')
  })
})

it('Merkmale nehmen keine Beteiligten auf, Wohnort, Volkszählung und eigene Ereignisse schon', () => {
  expect(['OCCU', 'TITL', 'RELI', 'PROP', 'FACT'].filter(takesParticipants)).toEqual([])
  expect(['BAPM', 'RESI', 'CENS', 'EVEN', 'WILL'].filter(takesParticipants)).toHaveLength(5)
})

it('Der Anlass hat eine feste Wendung oder nennt die Bezeichnung', () => {
  expect(occasionOf('death')).toBe('beim Tod')
  expect(occasionOf('marriage')).toBe('bei der Heirat')
  expect(occasionOf('event', { id: 'e', type: 'CHR' })).toBe('bei der Taufe')
  expect(occasionOf('event', { id: 'e', type: 'EVEN', description: 'Umzug' })).toBe('bei „Umzug“')
})

it('Jedes Ereignis hat einen eigenen Schlüssel', () => {
  const keys = [
    entry({ personId: 'a', fact: 'birth' }), entry({ personId: 'a', fact: 'death' }),
    entry({ personId: 'a', fact: 'event', detailId: 'e' }), entry({ relationshipId: 'a', fact: 'marriage' })
  ].map(eventKey)
  expect(new Set(keys).size).toBe(4)
  expect(eventKey(entry({ id: 'y', personId: 'a', fact: 'birth', participantId: 'b' }))).toBe(keys[0])
})

describe('Rückverweis', () => {
  const people = [
    person('Anna', { sex: 'F' }), person('Karl', { events: [{ id: 'taufe', type: 'BAPM', date: '12. März 1901' }] }),
    person('Emil', { birthDate: '1880' }), person('Rosa')
  ]
  const relationships: Relationship[] = [
    { id: 'ehe', type: 'partner', fromPersonId: 'Emil', toPersonId: 'Rosa', status: 'active', marriage: { date: '1899' } }
  ]
  const lines = (participants: Participant[], from = people): string[] =>
    involvementsOf('Anna', participants, from, relationships)
      .map(({ when, text, owners }) => [when, text, owners.map(displayName).join(' und ')].filter(Boolean).join(' '))

  it('nennt Jahr, Rolle, Anlass und Person, nach der Zeit und Undatiertes zuletzt', () => {
    expect(lines([
      entry({ id: '1', personId: 'Rosa', fact: 'birth' }),
      entry({ id: '2', personId: 'Karl', fact: 'event', detailId: 'taufe', role: 'godparent' }),
      entry({ id: '3', relationshipId: 'ehe', fact: 'marriage', role: 'best_man' })
    ])).toEqual([
      '1899 Trauzeugin bei der Heirat von Emil Beispiel und Rosa Beispiel',
      '1901 Patin bei der Taufe von Karl Beispiel',
      'Zeugin bei der Geburt von Rosa Beispiel'
    ])
  })

  it('zeigt zwei Rollen am selben Ereignis einzeln', () => {
    const taufe = { personId: 'Karl', fact: 'event', detailId: 'taufe' } as const
    expect(lines([entry({ id: '1', ...taufe, role: 'godparent' }), entry({ id: '2', ...taufe })])).toHaveLength(2)
  })

  it('fehlt für andere, für bloße Namen und wenn Person, Partner oder Ereignis nicht zu sehen sind', () => {
    const hidden = people.filter(({ id }) => id !== 'Rosa')
    expect(lines([
      entry({ id: '1', personId: 'Karl', participantId: 'Emil' }),
      entry({ id: '2', personId: 'Karl', participantId: undefined, name: 'Anna Beispiel' }),
      entry({ id: '3', personId: 'Karl', fact: 'event', detailId: 'weg' }),
      entry({ id: '4', personId: 'Rosa' }), entry({ id: '5', relationshipId: 'ehe', fact: 'marriage' })
    ], hidden)).toEqual([])
  })
})
