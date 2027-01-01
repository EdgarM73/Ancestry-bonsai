import { useContext, useMemo } from 'react'
import { formatLifeDates, shortenDate } from '../../shared/life-event'
import { displayName } from '../../shared/person-name'
import type { Person, Portrait, Relationship } from '../../shared/types'
import { useFontScale } from './font-scale'
import { MediaContext } from './media-context'
import { cardHeight, cardWidth, layoutFamilyTree, limitPeople, maxPeople, portraitCardWidth } from './tree-layout'
import { PortraitSwitch } from './PortraitSwitch'
import { usePortraits, usePortraitSwitch } from './usePortraits'
import { ZoomCanvas, type Point } from './ZoomCanvas'

interface FamilyTreeProps {
  people: Person[]
  relationships: Relationship[]
  selectedPersonId: string | null
  onSelect: (personId: string) => void
  onOpen: (personId: string) => void
}

export function PersonCardText({ person, portrait }: { person: Person; portrait?: Portrait }) {
  const text = (
    <>
      <strong>{displayName(person)}</strong>
      {(person.birthDate || person.death) && (
        <span>{person.death ? formatLifeDates(person, shortenDate) : person.birthDate}</span>
      )}
    </>
  )
  // Der Name steht daneben, das Bild braucht keinen eigenen Text.
  return portrait ? <><img src={portrait.url} alt="" /><span className="card-text">{text}</span></> : text
}

export function FamilyTree({ people, relationships, selectedPersonId, onSelect, onOpen }: FamilyTreeProps) {
  // Nur bei mehr als 500 Personen hängt der Ausschnitt von der Auswahl ab.
  const sectionStart = people.length > maxPeople ? selectedPersonId : null
  const shown = useMemo(() => limitPeople(people, relationships, sectionStart), [people, relationships, sectionStart])
  const [showPortraits, setShowPortraits] = usePortraitSwitch()
  const { portraits, problem } = usePortraits(shown.map(({ id }) => id), useContext(MediaContext)?.records)
  const hasPortraits = shown.some(({ id }) => portraits.has(id))
  // Ohne Porträt im Ausschnitt bleibt alles wie ohne diese Funktion.
  const width = hasPortraits && showPortraits ? portraitCardWidth : cardWidth
  const layout = useMemo(() => layoutFamilyTree(shown, relationships, width), [shown, relationships, width])

  const relatedIds = useMemo(() => new Set(relationships.flatMap((relationship) =>
    relationship.fromPersonId === selectedPersonId ? [relationship.toPersonId]
      : relationship.toPersonId === selectedPersonId ? [relationship.fromPersonId] : []
  )), [relationships, selectedPersonId])

  // Karten und Abstände wachsen mit der Schrift; sonst wäre der zweite Teil langer Namen abgeschnitten.
  const { probe, fontScale } = useFontScale()
  const pointOf = (personId: string | null): Point | null => {
    const node = layout.nodes.find((entry) => entry.person.id === personId)
    return node ? { x: (node.x + layout.cardWidth / 2) * fontScale, y: (node.y + cardHeight / 2) * fontScale } : null
  }

  /** Die ausgewählte oder die am stärksten vernetzte Person. */
  function findStart(): Point | null {
    const shown = new Set(layout.nodes.map((node) => node.person.id))
    if (selectedPersonId && shown.has(selectedPersonId)) return pointOf(selectedPersonId)
    const counts = new Map<string, number>()
    for (const { fromPersonId, toPersonId } of relationships) {
      for (const id of [fromPersonId, toPersonId]) {
        if (shown.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1)
      }
    }
    const [start] = [...counts].sort((left, right) => right[1] - left[1])
    return pointOf(start?.[0] ?? layout.nodes[0]?.person.id ?? null)
  }

  return (
    <>
      <span ref={probe} className="font-probe" aria-hidden="true">M</span>
      {hasPortraits && <PortraitSwitch checked={showPortraits} onChange={setShowPortraits} />}
      {problem && <p className="hint" role="status">Porträts konnten nicht geladen werden: {problem}</p>}
      <ZoomCanvas width={layout.width * fontScale} height={layout.height * fontScale} label="Stammbaum" wholeLabel="Ganzer Baum"
        layout={layout} start={findStart} selection={pointOf(selectedPersonId)} hasSelection={selectedPersonId !== null}>
        {[false, true].map((highlighted) => layout.lines
          .filter((line) => highlighted === (selectedPersonId !== null && line.personIds.includes(selectedPersonId)))
          .map((line) => (
            <path
              key={line.id}
              d={line.path}
              transform={fontScale === 1 ? undefined : `scale(${fontScale})`}
              className={`tree-line ${line.type} ${highlighted ? 'highlighted' : ''}`}
            />
          )))}
        {layout.unconnectedY !== undefined && layout.unconnectedY > 0 && (
          <text x={0} y={(layout.unconnectedY - 16) * fontScale} className="tree-caption">Ohne Verbindung in dieser Ansicht</text>
        )}
        {layout.nodes.map(({ person, x, y }) => (
          <foreignObject key={person.id} x={x * fontScale} y={y * fontScale}
            width={layout.cardWidth * fontScale} height={cardHeight * fontScale}>
            <button
              type="button"
              className={`person-card ${selectedPersonId === person.id ? 'selected' : ''} ${
                relatedIds.has(person.id) ? 'related' : ''} ${showPortraits && portraits.has(person.id) ? 'with-portrait' : ''}`}
              aria-pressed={selectedPersonId === person.id}
              title={[displayName(person), formatLifeDates(person)].filter(Boolean).join(', ')}
              onClick={() => onSelect(person.id)}
              onDoubleClick={() => onOpen(person.id)}
            >
              <PersonCardText person={person} portrait={showPortraits ? portraits.get(person.id) : undefined} />
            </button>
          </foreignObject>
        ))}
      </ZoomCanvas>
      <p className="tree-hint">
        Ziehen zum Verschieben, Strg + Mausrad zum Zoomen. Durchgezogene Linien: Eltern und Kinder;
        gestrichelt: Partnerschaft; gepunktet: Adoptiv- oder Pflegebeziehung.
      </p>
      {people.length > maxPeople && (
        <p role="status">
          Es werden {maxPeople} von {people.length} Personen angezeigt, beginnend bei der ausgewählten Person.
        </p>
      )}
    </>
  )
}
