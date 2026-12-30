import { describe, expect, it } from 'vitest'
import { buildSimilarIndex, editDistance, findSimilar, maxSimilar } from './similar-names'
import type { Person } from './types'

/** „Anna Maier, geboren 1850“: Vorname, Nachname und Geburtsdatum. */
const person = (text: string, more: Partial<Person> = {}): Person => {
  const [name, birthDate] = text.split(', geboren ')
  const words = name.split(' ')
  return { id: text, firstName: words.slice(0, -1).join(' '), lastName: words.at(-1) ?? '', birthDate, ...more } as Person
}
const search = (query: string, ...names: string[]): string[] =>
  findSimilar(buildSimilarIndex(names.map((name) => person(name))), query).map(({ id }) => id)

describe('Ähnliche Schreibweisen', () => {
  it.each([
    ['Maier', 'Meyer'], ['Schmitt', 'Schmidt'], ['Mueller', 'Müller'], ['Beutiln', 'Beutlin'], ['Hans', 'Johann Test'],
    ['Hans Maier', 'Johann Meyer'], ['Maier-Schmitt', 'Meyer-Schmidt'], ['maier 1850', 'Meyer, geboren 12.3.1850'],
    // Der Tippfehler lässt „ae“, „oe“ oder „ue“ entstehen, das kein Umlaut ist.
    ['Loenz', 'Lorenz'], ['Döel', 'Döbel'], ['Loenz-Schmitt', 'Lorenz-Schmidt']
  ])('findet mit „%s“ auch %s', (query, name) => {
    expect(search(query, name, 'Xaver Zzyzx')).toEqual([name])
  })

  it('ordnet nach der Zahl abweichender Buchstaben, bei gleicher nach dem Namen', () => {
    expect(search('Meier', 'Mohr', 'Meyer')).toEqual(['Meyer', 'Mohr'])
    expect(search('Meier', 'Berta Meyer', 'Anna Meyer', 'Anna Maier')).toEqual(['Anna Maier', 'Anna Meyer', 'Berta Meyer'])
  })

  it.each([
    ['Ulm', 'Elm'], ['Maier 1850', 'Meyer, geboren 1851'], ['Meyer', 'Meyer'], ['', 'Meyer'], ['  ', 'Meyer'],
    ['1850', 'Meyer, geboren 1851'], ['Hans Maier', 'Johann Schulze'], ['Garten', 'Baum'], ['-', 'Meyer']
  ])('lässt bei „%s“ %s weg', (query, name) => {
    expect(search(query, name)).toEqual([])
  })

  it('findet auch Geburtsnamen und Rufnamen', () => {
    const index = buildSimilarIndex([
      person('Anna Beispiel', { names: [{ id: 'n', firstName: 'Anna', lastName: 'Meyer' }] }),
      person('Berta Beispiel', { callName: 'Kathrin' })
    ])
    expect(findSimilar(index, 'Maier').map(({ firstName }) => firstName)).toEqual(['Anna'])
    expect(findSimilar(index, 'Katharina').map(({ firstName }) => firstName)).toEqual(['Berta'])
  })

  it('kommt mit anderen Schriften und leeren Namen zurecht', () => {
    expect(search('Иванов', 'Пётр Иванова')).toEqual([])
    expect(search('Иваноф', 'Пётр Иванов', '')).toEqual(['Пётр Иванов'])
  })

  it('liefert höchstens zwanzig', () => {
    expect(search('Maier', ...Array.from({ length: 30 }, (_, index) => `Kind${index} Meyer`))).toHaveLength(maxSimilar)
  })

  it('bleibt bei 5.000 Personen schnell', () => {
    const names = ['Meyer', 'Schmidt', 'Beutlin', 'Müller', 'Hoffmann', 'Lennister', 'Targaryen', 'Schulze', 'Wagner', 'Becker']
    const people = Array.from({ length: 5000 }, (_, index) => person(`Johann Peter${index} ${names[index % 10]}`))
    const started = performance.now()
    const index = buildSimilarIndex(people)
    const built = performance.now()
    findSimilar(index, 'Johan Hofmann')
    expect(built - started).toBeLessThan(1000)
    expect(performance.now() - built).toBeLessThan(200)
  })
})

describe('Abstand zweier Wörter', () => {
  it.each([
    ['abc', 'acb', 1], ['kitten', 'sitting', 3], ['', 'ab', 2], ['ab', '', 2], ['gleich', 'gleich', 0]
  ])('zählt %s und %s', (left, right, count) => {
    expect(editDistance(left, right)).toBe(count)
  })
})
