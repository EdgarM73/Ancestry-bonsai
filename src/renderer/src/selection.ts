import type { Hint, HintGroup } from '../../shared/people-check'

/** Personen einer Gruppe in „Bestand prüfen“, die gemeinsam als privat gekennzeichnet werden sollen. */
export interface Selection {
  group: HintGroup
  ids: ReadonlySet<string>
}

export function toggled(ids: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(ids)
  if (!next.delete(id)) next.add(id)
  return next
}

/** Nur, wer noch in der Gruppe steht; inzwischen kann jemand als verstorben eingetragen sein. */
export function stillListed(ids: ReadonlySet<string>, hints: Hint[]): string[] {
  return hints.map(({ personId }) => personId).filter((id) => ids.has(id))
}

const countPeople = (count: number): string => count === 1 ? '1 Person' : `${count} Personen`

export function confirmText(count: number): string {
  return `${countPeople(count)} als privat kennzeichnen?\n\n`
    + 'Wer nur ansehen darf, sieht sie danach nicht mehr, ebenso wenig ihre Beziehungen und die Bilder, auf denen sie '
    + 'vermerkt sind. Auch die KI bekommt sie nicht. Andere Angaben ändern sich nicht.'
}

/** „hidden“: Private Personen sind in den Einstellungen ausgeblendet. */
export function markedMessage(count: number, hidden: boolean): string {
  if (count === 0) return 'Diese Personen waren schon als privat gekennzeichnet'
  const message = `${countPeople(count)} als privat gekennzeichnet`
  return hidden ? `${message}. ${count === 1 ? 'Sie ist' : 'Sie sind'} jetzt ausgeblendet.` : message
}
