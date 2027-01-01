import type { Relationship, Task } from './types'

/** Offene in Reihenfolge des Anlegens, erledigte mit der zuletzt erledigten zuerst. */
export function splitTasks(tasks: Task[]): { open: Task[]; done: Task[] } {
  return {
    open: tasks.filter((task) => !task.doneAt),
    done: tasks.filter((task) => task.doneAt).sort((left, right) => right.doneAt!.localeCompare(left.doneAt!))
  }
}

/** Eigene und die der Partnerschaften dieser Person. */
export function tasksOfPerson(tasks: Task[], personId: string, relationships: Relationship[]): Task[] {
  const partnerships = new Set(relationships.filter((entry) => entry.type === 'partner'
    && (entry.fromPersonId === personId || entry.toPersonId === personId)).map(({ id }) => id))
  return tasks.filter((task) => task.personId === personId || partnerships.has(task.relationshipId ?? ''))
}

/** Ohne eigene Spalte für den Hinweis ist nur der Text auf allen Geräten gleich. */
export const hasOpenTask = (tasks: Task[], personId: string, text: string): boolean =>
  tasks.some((task) => !task.doneAt && task.personId === personId && task.text.trim() === text.trim())

/** Ohne Besitzer immer; sonst nur, wenn er in „shownIds“ steht. */
export function visibleTasks(tasks: Task[], shownIds: ReadonlySet<string>): Task[] {
  return tasks.filter(({ personId, relationshipId }) => {
    const owner = personId ?? relationshipId
    return !owner || shownIds.has(owner)
  })
}
