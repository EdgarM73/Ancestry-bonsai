import type { Person } from './types'

type Names = Pick<Person, 'firstName' | 'lastName'>

export const missingNameMessage = 'Bitte mindestens einen Vor- oder Nachnamen angeben.'

/** In der Ahnenforschung ist oft nur ein Namensteil bekannt; einer genügt. */
export function hasName(person: Names): boolean {
  return Boolean(person.firstName.trim() || person.lastName.trim())
}

export function assertHasName(person: Names): void {
  if (!hasName(person)) throw new Error(missingNameMessage)
}

export function displayName(person: Names): string {
  return [person.firstName.trim(), person.lastName.trim()].filter(Boolean).join(' ') || 'Ohne Namen'
}

/** Für nach Nachnamen geordnete Listen, zum Beispiel „Beispiel, Anna“. */
export function listName(person: Names): string {
  return [person.lastName.trim(), person.firstName.trim()].filter(Boolean).join(', ') || 'Ohne Namen'
}
