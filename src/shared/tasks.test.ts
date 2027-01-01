import { describe, expect, it } from 'vitest'
import { hasOpenTask, splitTasks, tasksOfPerson, visibleTasks } from './tasks'
import type { Relationship, Task } from './types'

const task = (id: string, more: Partial<Task> = {}): Task => ({ id, text: id, createdAt: '2026-01-01T00:00:00.000Z', ...more })
const ids = (tasks: Task[]): string[] => tasks.map(({ id }) => id)
const partner = { id: 'r', type: 'partner', fromPersonId: 'a', toPersonId: 'b', status: 'active' } as Relationship

describe('Aufgaben', () => {
  it('trennt offene von erledigten; zuletzt Erledigtes steht oben', () => {
    const tasks = [
      task('1'), task('2', { doneAt: '2026-02-01T00:00:00.000Z' }), task('3'), task('4', { doneAt: '2026-03-01T00:00:00.000Z' })
    ]
    const { open, done } = splitTasks(tasks)
    expect(ids(open)).toEqual(['1', '3'])
    expect(ids(done)).toEqual(['4', '2'])
  })

  it('gibt einer Person ihre Aufgaben und die ihrer Partnerschaften', () => {
    const tasks = [task('own', { personId: 'a' }), task('pair', { relationshipId: 'r' }), task('other', { personId: 'b' }), task('free')]
    expect(ids(tasksOfPerson(tasks, 'a', [partner]))).toEqual(['own', 'pair'])
    expect(ids(tasksOfPerson(tasks, 'b', [partner]))).toEqual(['pair', 'other'])
    expect(tasksOfPerson(tasks, 'c', [partner])).toEqual([])
  })

  it('erkennt eine offene Aufgabe mit gleichem Text bei derselben Person', () => {
    const tasks = [task('1', { personId: 'a', text: 'Ohne Geburtsjahr.' }), task('2', { personId: 'a', text: 'Alt', doneAt: '2026-02-01T00:00:00.000Z' })]
    expect(hasOpenTask(tasks, 'a', '  Ohne Geburtsjahr. ')).toBe(true)
    expect(hasOpenTask(tasks, 'b', 'Ohne Geburtsjahr.')).toBe(false)
    expect(hasOpenTask(tasks, 'a', 'Alt')).toBe(false)
  })

  it('blendet Aufgaben verborgener Besitzer aus und behält die ohne Besitzer', () => {
    const tasks = [task('shown', { personId: 'a' }), task('hidden', { personId: 'x' }), task('pair', { relationshipId: 'r' }), task('free')]
    expect(ids(visibleTasks(tasks, new Set(['a'])))).toEqual(['shown', 'free'])
    expect(ids(visibleTasks(tasks, new Set(['a', 'r'])))).toEqual(['shown', 'pair', 'free'])
  })
})
