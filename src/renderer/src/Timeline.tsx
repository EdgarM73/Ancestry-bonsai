import { useMemo } from 'react'
import { displayName } from '../../shared/person-name'
import { buildTimeline } from '../../shared/timeline'
import type { Person, Relationship } from '../../shared/types'

/** Mit weniger datierten Einträgen wiederholte der Lebenslauf nur die Angaben. */
const smallestTimeline = 3

interface TimelineProps {
  person: Person
  people: Person[]
  relationships: Relationship[]
  onOpen: (personId: string) => void
}

export function Timeline({ person, people, relationships, onOpen }: TimelineProps) {
  const entries = useMemo(() => buildTimeline(person, people, relationships), [person, people, relationships])
  if (entries.filter(({ dated }) => dated).length < smallestTimeline) return null
  return (
    <>
      <h4 id="timeline-title">Lebenslauf</h4>
      <table className="timeline" aria-labelledby="timeline-title">
        <thead><tr><th scope="col">Jahr</th><th scope="col">Alter</th><th scope="col">Ereignis</th></tr></thead>
        <tbody>
          {entries.map(({ key, when, age, text, person: relative, after, kin }) => (
            <tr key={key} className={kin ? 'kin' : undefined}>
              <td>{when ?? 'ohne Datum'}</td>
              <td>{age}</td>
              <td>
                {text}
                {relative && <>{' '}<button type="button" className="name-button" onClick={() => onOpen(relative.id)}>
                  {displayName(relative)}</button></>}
                {after && <div>{after}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
