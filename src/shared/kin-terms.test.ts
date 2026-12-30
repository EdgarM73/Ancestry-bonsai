import { describe, expect, it } from 'vitest'
import { describeChainStep, describeWay } from './kin-terms'
import type { KinNames } from './kin-terms'
import type { KinWay } from './kin-ways'

/** „p…“ stehen in der ersten Linie, „q…“ in der zweiten, „v“ ist der Vorfahr. */
const names = (sexes: Record<string, string> = {}, parents: Record<string, string[]> = {}, adopted: string[] = []): KinNames => ({
  originOf: (_parentId, childId) => adopted.includes(childId) ? 'adoptive' : 'birth',
  person: (id) => ({ id, firstName: id.toUpperCase(), lastName: '', sex: sexes[id] }),
  parentsByBirth: (id) => parents[id] ?? []
})
const line = (name: string, length: number): string[] => Array.from({ length }, (_, index) => `${name}${index}`)
const way = (first: number, second: number, more: Partial<KinWay> = {}): KinWay =>
  ({ first: line('p', first), second: line('q', second), ancestors: ['v'], origin: 'birth', ...more })
const firstOf = ({ first, partner }: KinWay): string => partner?.side === 'first' ? partner.personId : first[0] ?? 'v'
const secondOf = ({ second, partner }: KinWay): string => partner?.side === 'second' ? partner.personId : second[0] ?? 'v'
const told = (shown: KinWay, sexes: Record<string, string> = {}, parents: Record<string, string[]> = {}) =>
  describeWay(shown, firstOf(shown), secondOf(shown), names(sexes, parents))
const title = (shown: KinWay, sex?: string): string => told(shown, sex ? { [secondOf(shown)]: sex } : {}).title

describe('Bezeichnungen für Verwandte', () => {
  it.each([
    [1, 0, 'Vater', 'Mutter', 'Elternteil'],
    [2, 0, 'Großvater', 'Großmutter', 'Großelternteil'],
    [3, 0, 'Urgroßvater', 'Urgroßmutter', 'Urgroßelternteil'],
    [4, 0, 'Ururgroßvater', 'Ururgroßmutter', 'Ururgroßelternteil'],
    [5, 0, '3-facher Urgroßvater', '3-fache Urgroßmutter', '3-facher Urgroßelternteil'],
    [0, 1, 'Sohn', 'Tochter', 'Kind'],
    [0, 2, 'Enkel', 'Enkelin', 'Enkelkind'],
    [0, 3, 'Urenkel', 'Urenkelin', 'Urenkelkind'],
    [0, 4, 'Ururenkel', 'Ururenkelin', 'Ururenkelkind'],
    [0, 6, '4-facher Urenkel', '4-fache Urenkelin', '4-faches Urenkelkind'],
    [1, 1, 'Bruder', 'Schwester', 'Bruder oder Schwester'],
    [2, 1, 'Onkel', 'Tante', 'Onkel oder Tante'],
    [3, 1, 'Großonkel', 'Großtante', 'Großonkel oder Großtante'],
    [4, 1, 'Urgroßonkel', 'Urgroßtante', 'Urgroßonkel oder Urgroßtante'],
    [6, 1, '3-facher Urgroßonkel', '3-fache Urgroßtante', '3-facher Urgroßonkel oder 3-fache Urgroßtante'],
    [1, 2, 'Neffe', 'Nichte', 'Neffe oder Nichte'],
    [1, 3, 'Großneffe', 'Großnichte', 'Großneffe oder Großnichte'],
    [1, 4, 'Urgroßneffe', 'Urgroßnichte', 'Urgroßneffe oder Urgroßnichte'],
    [2, 2, 'Cousin', 'Cousine', 'Cousin oder Cousine'],
    [3, 3, 'Cousin 2. Grades', 'Cousine 2. Grades', 'Cousin oder Cousine 2. Grades'],
    [3, 2, 'Onkel 2. Grades', 'Tante 2. Grades', 'Onkel oder Tante 2. Grades'],
    [4, 2, 'Großonkel 2. Grades', 'Großtante 2. Grades', 'Großonkel oder Großtante 2. Grades'],
    [4, 3, 'Onkel 3. Grades', 'Tante 3. Grades', 'Onkel oder Tante 3. Grades'],
    [2, 3, 'Neffe 2. Grades', 'Nichte 2. Grades', 'Neffe oder Nichte 2. Grades']
  ])('%i und %i Generationen: %s, %s, %s', (first, second, male, female, neutral) => {
    expect(title(way(first, second), 'M')).toBe(male)
    expect(title(way(first, second), 'F')).toBe(female)
    for (const sex of [undefined, 'X', 'U']) expect(title(way(first, second), sex)).toBe(neutral)
  })

  it('stehen in einem Satz mit beiden Namen', () => {
    expect(told(way(1, 0), { v: 'M' }).sentence).toBe('V ist der Vater von P0.')
    expect(told(way(2, 0), { v: 'F' }).sentence).toBe('V ist eine Großmutter von P0.')
    expect(told(way(0, 2)).sentence).toBe('Q0 ist ein Enkelkind von V.')
    expect(told(way(2, 2)).sentence).toBe('Q0 ist Cousin oder Cousine von P0.')
    expect(told(way(5, 0), { v: 'F' }).sentence).toBe('V ist eine 3-fache Urgroßmutter von P0.')
  })

  it('erklären ab dem zweiten Grad, wer dazwischensteht', () => {
    expect(told(way(3, 2), { q0: 'M', p1: 'F' }).explanation).toBe('Q0 ist ein Cousin von P1, der Mutter von P0.')
    expect(told(way(4, 2), { q0: 'F', p2: 'M' }).explanation).toBe('Q0 ist eine Cousine von P2, einem Großvater von P0.')
    expect(told(way(4, 3), { q0: 'M' }).explanation).toBe('Q0 ist ein Cousin 2. Grades von P1, einem Elternteil von P0.')
    expect(told(way(2, 3), { q0: 'M', q1: 'M' }).explanation).toBe('Q0 ist ein Sohn von Q1, einem Cousin von P0.')
    expect(told(way(3, 5), { q0: 'F', q2: 'F' }).explanation).toBe('Q0 ist eine Enkelin von Q2, einer Cousine 2. Grades von P0.')
    expect(told(way(3, 3)).explanation).toBe('Die gemeinsamen Vorfahren stehen bei beiden 3 Generationen höher.')
    for (const near of [way(1, 0), way(1, 1, { ancestors: ['v', 'w'] }), way(4, 1), way(1, 4), way(2, 2)]) expect(told(near).explanation).toBeUndefined()
  })

  it('unterscheiden auch in der Erklärung leibliche und Adoptiveltern', () => {
    const [up, down] = [way(3, 2, { origin: 'adoptive' }), way(2, 3, { origin: 'adoptive' })]
    expect(describeWay(up, 'p0', 'q0', names({ q0: 'F', p1: 'M' }, {}, ['p0'])).explanation)
      .toBe('Q0 ist eine Cousine von P1, dem Adoptivvater von P0.')
    expect(describeWay(up, 'p0', 'q0', names({ q0: 'F', p1: 'M' }, {}, ['p1'])).explanation)
      .toBe('Q0 ist eine Cousine von P1, dem Vater von P0.')
    expect(describeWay(down, 'p0', 'q0', names({ q0: 'F', q1: 'M' }, {}, ['q0'])).explanation)
      .toBe('Q0 ist eine Adoptivtochter von Q1, einem Cousin von P0.')
    expect(describeChainStep({ personId: 'v', relation: 'parent' }, 'p0', names({ v: 'M' }, {}, ['p0']))).toBe('Adoptivvater von P0')
    expect(describeChainStep({ personId: 'p0', relation: 'child' }, 'v', names({}, {}, ['p0']))).toBe('Adoptivkind von V')
    expect(describeChainStep({ personId: 'z', relation: 'partner' }, 'v', names({ z: 'F' }))).toBe('Partnerin von V')
  })

  it('nennen Halbgeschwister nur, wenn bei beiden zwei Eltern erfasst sind', () => {
    const siblings = way(1, 1)
    const sexes = { q0: 'M', v: 'F' }
    expect(told(siblings, sexes, { p0: ['v', 'a'], q0: ['v', 'b'] })).toMatchObject({ title: 'Halbbruder', explanation: undefined })
    expect(told(siblings, {}, { p0: ['v', 'a'], q0: ['v', 'b'] }).title).toBe('Halbbruder oder Halbschwester')
    expect(told(siblings, sexes, { p0: ['v', 'a'], q0: ['v'] })).toMatchObject({
      title: 'Bruder', explanation: 'Gemeinsam erfasst ist nur die Mutter, V. Ob es Halbgeschwister sind, ist offen.'
    })
    expect(told({ ...siblings, ancestors: ['v', 'w'] }, sexes, { p0: ['v', 'w'], q0: ['v', 'w'] }))
      .toMatchObject({ title: 'Bruder', explanation: undefined })
  })

  it('nennen Adoption und Pflege', () => {
    expect(title(way(1, 0, { origin: 'adoptive' }), 'M')).toBe('Adoptivvater')
    expect(title(way(1, 0, { origin: 'foster' }), 'F')).toBe('Pflegemutter')
    expect(title(way(1, 0, { origin: 'foster' }))).toBe('Pflegeelternteil')
    expect(title(way(0, 1, { origin: 'adoptive' }), 'F')).toBe('Adoptivtochter')
    expect(title(way(0, 1, { origin: 'foster' }))).toBe('Pflegekind')
    expect(title(way(2, 0, { origin: 'adoptive' }), 'M')).toBe('Großvater über Adoption')
    expect(told(way(1, 1, { origin: 'foster' }), { q0: 'F' }).sentence).toBe('Q0 ist eine Schwester von P0 (über Pflegefamilie).')
  })
})

describe('Bezeichnungen für Angeheiratete', () => {
  const partner = (side: 'first' | 'second', more = {}) => ({ side, personId: 'z', married: true, ended: false, ...more })

  it('nennen den Partner selbst', () => {
    const couple = (more = {}) => way(0, 0, { partner: partner('second', more) })
    expect([title(couple(), 'M'), title(couple(), 'F'), title(couple())]).toEqual(['Ehemann', 'Ehefrau', 'Ehepartner'])
    const unmarried = couple({ married: false })
    expect([title(unmarried, 'M'), title(unmarried, 'F'), title(unmarried)]).toEqual(['Partner', 'Partnerin', 'Partner oder Partnerin'])
    expect(told(couple({ ended: true }), { z: 'F' }).sentence).toBe('Z ist die Ehefrau von V (frühere Partnerschaft).')
  })

  it.each([
    ['Elternteil des Partners', way(1, 0, { partner: partner('first') }), 'Schwiegervater', 'Schwiegermutter', 'Schwiegerelternteil'],
    ['Partner des Kindes', way(0, 1, { partner: partner('second') }), 'Schwiegersohn', 'Schwiegertochter', 'Schwiegerkind'],
    ['Geschwister des Partners', way(1, 1, { partner: partner('first') }), 'Schwager', 'Schwägerin', 'Schwager oder Schwägerin'],
    ['Partner von Geschwistern', way(1, 1, { partner: partner('second') }), 'Schwager', 'Schwägerin', 'Schwager oder Schwägerin'],
    ['Partner eines Elternteils', way(1, 0, { partner: partner('second') }), 'Stiefvater', 'Stiefmutter', 'Stiefelternteil'],
    ['Kind des Partners', way(0, 1, { partner: partner('first') }), 'Stiefsohn', 'Stieftochter', 'Stiefkind']
  ])('%s', (_name, shown, male, female, neutral) => {
    expect([title(shown, 'M'), title(shown, 'F'), title(shown)]).toEqual([male, female, neutral])
    expect(told(shown).explanation).toBeUndefined()
  })

  it('umschreiben alles Weitere', () => {
    const wife = told(way(2, 1, { partner: partner('second') }), { z: 'F', q0: 'M' })
    expect(wife).toEqual({ title: 'Ehefrau von Q0', sentence: 'Z ist die Ehefrau von Q0, einem Onkel von P0.', explanation: undefined })
    const nephew = told(way(1, 2, { partner: partner('second', { married: false }) }), { z: 'F', q0: 'M' })
    expect(nephew.sentence).toBe('Z ist die Partnerin von Q0, einem Neffen von P0.')
    const uncle = told(way(2, 1, { partner: partner('first') }), { p0: 'F', q0: 'M' })
    expect(uncle).toEqual({ title: 'Onkel von P0', sentence: 'Q0 ist ein Onkel von P0, der Ehefrau von Z.', explanation: undefined })
    expect(told(way(2, 2, { partner: partner('second', { ended: true }) }), { z: 'M' }).sentence)
      .toBe('Z ist der Ehemann von Q0, Cousin oder Cousine von P0 (frühere Partnerschaft).')
  })
})
