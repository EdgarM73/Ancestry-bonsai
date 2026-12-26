import { nameTypeLabels, sexLabels } from './details'
import { formatPlace } from './life-event'
import { displayName, hasName } from './person-name'
import type { MergeChoices, MergeField, Person, PersonName } from './types'

/** Regeln für das Zusammenführen zweier Einträge derselben Person; die Oberfläche und das Speichern nutzen dieselben. */

export interface MergeLine {
  field: MergeField
  label: string
  /** Angaben der ersten und der zweiten Person. */
  texts: [string | undefined, string | undefined]
  /** Beide haben etwas eingetragen, das sich widerspricht. */
  needsChoice: boolean
}

const trimmed = (text: string | undefined): string | undefined => text?.trim() || undefined

interface FieldRule {
  label: string
  text: (person: Person) => string | undefined
  /** Ohne Angabe gelten verschiedene Texte als Widerspruch. */
  differs?: (first: Person, second: Person) => boolean
}

const sameName = (first: Person, second: Person): boolean =>
  first.firstName.trim() === second.firstName.trim() && first.lastName.trim() === second.lastName.trim()

const bothDiffer = (first: string | undefined, second: string | undefined): boolean =>
  Boolean(first && second && first !== second)

const place = (
  label: string, read: (person: Person) => { place?: string; placeAccuracy?: Person['birthPlaceAccuracy'] } | undefined
): FieldRule => ({
  label,
  text: (person) => formatPlace(trimmed(read(person)?.place), read(person)?.placeAccuracy),
  differs: (first, second) => trimmed(read(first)?.place) !== trimmed(read(second)?.place)
    || bothDiffer(read(first)?.placeAccuracy, read(second)?.placeAccuracy)
})

const rules: Record<MergeField, FieldRule> = {
  name: {
    label: 'Name',
    text: (person) => hasName(person) ? [
      displayName(person), trimmed(person.nameType) && `(${nameTypeLabels[person.nameType!] ?? person.nameType})`
    ].filter(Boolean).join(' ') : undefined,
    differs: (first, second) => !sameName(first, second) || bothDiffer(trimmed(first.nameType), trimmed(second.nameType))
  },
  nickname: { label: 'Spitzname', text: (person) => trimmed(person.nickname) },
  callName: { label: 'Rufname', text: (person) => trimmed(person.callName) },
  // „Unbekannt“ widerspricht keiner genaueren Angabe.
  sex: { label: 'Geschlecht', text: ({ sex }) => sex && sex !== 'U' ? sexLabels[sex] ?? sex : undefined },
  birthDate: { label: 'Geburtsdatum', text: (person) => trimmed(person.birthDate) },
  birthPlace: place('Geburtsort', (person) => ({ place: person.birthPlace, placeAccuracy: person.birthPlaceAccuracy })),
  birthDescription: { label: 'Beschreibung der Geburt', text: (person) => trimmed(person.birthDescription) },
  deathDate: { label: 'Sterbedatum', text: (person) => trimmed(person.death?.date) },
  deathPlace: place('Sterbeort', (person) => person.death),
  deathDescription: { label: 'Beschreibung des Todes', text: (person) => trimmed(person.death?.description) }
}

const fields = Object.keys(rules) as MergeField[]

/** Nur Angaben, zu denen mindestens eine der beiden Personen etwas sagt. */
export function compareForMerge(first: Person, second: Person): MergeLine[] {
  return fields.flatMap((field) => {
    const { label, text, differs } = rules[field]
    const texts: MergeLine['texts'] = [text(first), text(second)]
    if (!texts[0] && !texts[1]) return []
    const needsChoice = Boolean(texts[0] && texts[1]) && (differs ? differs(first, second) : texts[0] !== texts[1])
    return [{ field, label, texts, needsChoice }]
  })
}

/** Hängt den zweiten Text an, sofern er nicht schon enthalten ist. */
export function joinTexts(first: string | null | undefined, second: string | null | undefined): string | undefined {
  const [left, right] = [first?.trim() ?? '', second?.trim() ?? '']
  if (left.includes(right)) return left || undefined
  return right.includes(left) ? right : `${left}\n\n${right}`
}

/**
 * Vereint die festen Angaben. Weitere Namen und Ereignisse fehlen im Ergebnis, weil sie einzeln übernommen
 * werden; „otherName“ ist der nicht gewählte Hauptname.
 */
export function mergePersons(
  first: Person, second: Person, choices: MergeChoices
): { person: Omit<Person, 'id'>; otherName?: { from: 'first' | 'second'; name: Omit<PersonName, 'id'> } } {
  const lines = new Map(compareForMerge(first, second).map((line) => [line.field, line]))
  const chosen = (field: MergeField): Person => {
    const line = lines.get(field)
    if (!line?.needsChoice) return line && !line.texts[0] ? second : first
    const choice = Object.hasOwn(choices, field) ? choices[field] : undefined
    if (choice !== 'first' && choice !== 'second') {
      throw new Error(`Bitte entscheiden, welche Angabe gilt: ${line.label}.`)
    }
    return choice === 'first' ? first : second
  }
  const accuracyOf = (
    field: MergeField, read: (person: Person) => Person['birthPlaceAccuracy']
  ): Person['birthPlaceAccuracy'] => {
    const own = read(chosen(field))
    // Derselbe Ort, aber nur einmal beurteilt.
    return own ?? (lines.get(field)?.texts.every(Boolean) && !lines.get(field)!.needsChoice
      ? read(first) ?? read(second) : undefined)
  }
  const named = chosen('name')
  const other = named === first ? second : first
  const isDead = first.death || second.death
  const sexed = chosen('sex')
  const hasOtherName = lines.get('name')?.needsChoice
    && ![...first.names ?? [], ...second.names ?? []].some((name) =>
      name.firstName.trim() === other.firstName.trim() && name.lastName.trim() === other.lastName.trim()
      && (!trimmed(other.nameType) || trimmed(other.nameType) === trimmed(name.type)))
  return {
    person: {
      firstName: named.firstName, lastName: named.lastName,
      nameType: trimmed(named.nameType) ?? (sameName(first, second) ? trimmed(other.nameType) : undefined),
      nickname: trimmed(chosen('nickname').nickname),
      callName: trimmed(chosen('callName').callName),
      sex: sexed.sex ?? (sexed === first ? second : first).sex,
      birthDate: chosen('birthDate').birthDate,
      birthPlace: chosen('birthPlace').birthPlace,
      birthPlaceAccuracy: accuracyOf('birthPlace', (person) => person.birthPlaceAccuracy),
      birthDescription: chosen('birthDescription').birthDescription,
      ...(isDead ? {
        death: {
          date: chosen('deathDate').death?.date,
          place: chosen('deathPlace').death?.place,
          placeAccuracy: accuracyOf('deathPlace', (person) => person.death?.placeAccuracy),
          description: chosen('deathDescription').death?.description
        }
      } : {}),
      notes: joinTexts(first.notes, second.notes),
      // Was einmal als privat galt, soll durch das Zusammenführen nicht öffentlich werden.
      private: Boolean(first.private || second.private)
    },
    ...(hasOtherName ? {
      otherName: {
        from: named === first ? 'second' as const : 'first' as const,
        name: { firstName: other.firstName.trim(), lastName: other.lastName.trim(), type: trimmed(other.nameType) }
      }
    } : {})
  }
}
