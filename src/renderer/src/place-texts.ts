const countEntries = (count: number): string => count === 1 ? '1 Eintrag' : `${count} Einträge`
const countIn = (count: number): string => count === 1 ? '1 Eintrag' : `${count} Einträgen`

interface RenameQuestion {
  from: string
  to: string
  count: number
  /** Einträge, die schon so lauten. */
  existing: number
  /** Der Geräteabgleich ist eingerichtet. */
  syncing: boolean
}

export function renameQuestion({ from, to, count, existing, syncing }: RenameQuestion): string {
  return [
    `„${from}“ bei ${countIn(count)} in „${to}“ ändern?`,
    existing > 0 && `„${to}“ steht schon bei ${countIn(existing)}. Danach lassen sich beide nur noch mit „Rückgängig“ trennen.`,
    syncing && 'Hat ein anderes Gerät dasselbe Ereignis inzwischen geändert, etwa das Datum, fragt der Geräteabgleich später nach.'
  ].filter(Boolean).join('\n\n')
}

/** „wanted“ ausgewählt, „done“ geändert; der Rest lautete inzwischen anders. */
export function renamedMessage(wanted: number, done: number): string {
  if (done === 0) return 'Kein Ort geändert, die Einträge lauten inzwischen anders'
  const message = `Schreibweise bei ${countIn(done)} geändert`
  return done < wanted ? `${message}. ${countEntries(wanted - done)} ${wanted - done === 1 ? 'lautet' : 'lauten'} inzwischen anders.` : message
}

export const hiddenEntries = (count: number): string => count === 1
  ? '1 Eintrag mit diesem Ort gehört zu ausgeblendeten privaten Personen und wird nicht geändert.'
  : `${count} Einträge mit diesem Ort gehören zu ausgeblendeten privaten Personen und werden nicht geändert.`

export const countEvents = (count: number): string => count === 0 ? 'Kein Ereignis' : count === 1 ? '1 Ereignis' : `${count} Ereignisse`
