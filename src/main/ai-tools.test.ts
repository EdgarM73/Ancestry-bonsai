import { describe, expect, it } from 'vitest'
import type { Person, Relationship } from '../shared/types'
import { answerReadTool, readTools } from './ai-tools'

const person = (id: string, firstName: string): Person =>
  ({ id, firstName, lastName: 'Müller', birthDate: '', birthPlace: 'Ulm' })
const partner: Relationship = { id: 'r', type: 'partner', fromPersonId: 'hans', toPersonId: 'geheim', status: 'unknown' }

describe('Lesewerkzeuge für KI-Programme', () => {
  it('sind genau Suchen und Lesen', () => {
    expect(readTools.map(({ name }) => name)).toEqual(['personen_suchen', 'person_lesen'])
  })

  it('nennen höchstens 25 Treffer, aber die ganze Zahl', () => {
    const people = Array.from({ length: 30 }, (_, index) => person(`p${index}`, `Kind ${index}`))
    const found = answerReadTool('personen_suchen', { suche: 'Müller' }, people, []) as { treffer: number; personen: unknown[] }
    expect(found.treffer).toBe(30)
    expect(found.personen).toHaveLength(25)
  })

  it('weisen auf verborgene Angehörige nur hin, wenn deren Beziehung übergeben wurde', () => {
    const people = [person('hans', 'Hans')]
    const read = (relationships: Relationship[]) =>
      answerReadTool('person_lesen', { id: 'hans' }, people, relationships) as { partner: unknown[]; hinweis?: string }
    expect(read([partner]).partner).toEqual([])
    expect(read([partner]).hinweis).toContain('als privat gekennzeichnet')
    expect(read([])).not.toHaveProperty('hinweis')
  })

  it('lehnen Unbekanntes ab', () => {
    expect(() => answerReadTool('person_erstellen', {}, [], [])).toThrow('Dieses Werkzeug gibt es nicht.')
    expect(() => answerReadTool('person_lesen', { id: 'x' }, [], [])).toThrow('Diese Person gibt es nicht')
    expect(() => answerReadTool('personen_suchen', {}, [], [])).toThrow('„suche“ fehlt')
  })
})
