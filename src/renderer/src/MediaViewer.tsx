import { useContext, useEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { errorMessage } from '../../shared/error-message'
import { marksOf } from '../../shared/media-links'
import type { Mark } from '../../shared/media-links'
import { displayName } from '../../shared/person-name'
import type { Media, MediaRegion } from '../../shared/types'
import { FormActions, useSave } from './forms'
import { MediaContext } from './media-context'
import type { MediaData } from './media-context'
import { useEditing } from './permissions'
import { PersonPicker } from './PersonPicker'
import { portraitFrom } from './usePortraits'
import { nudge, regionFrom, startRegion } from './region'
import type { Point } from './region'

const percent = (value: number): string => `${Number((value * 100).toFixed(4))}%`
const boxStyle = ({ x, y, width, height }: MediaRegion): CSSProperties =>
  ({ left: percent(x), top: percent(y), width: percent(width), height: percent(height) })

interface MarkFormProps {
  media: Media
  data: MediaData
  personId: string
  onPerson: (personId: string) => void
  region: MediaRegion
  onClose: () => void
}

/** Wählt die Person zum Rechteck; als „inline-form“ hält es wie andere Formulare den Abgleich an. */
function MarkForm({ media, data, personId, onPerson, region, onClose }: MarkFormProps) {
  const { error, saving, run } = useSave()
  const person = data.people.find(({ id }) => id === personId)
  const links = data.records.links.filter((link) => link.mediaId === media.id)
  // An einer Quelle sieht „Ansehen“ das Bild erst, wenn es auch zu einer sichtbaren Person gehört.
  const opensToViewers = person && !person.private && links.some((link) => link.sourceId)
    && !links.some((link) => link.personId === personId)
  const save = (): Promise<void> => run(async () => {
    if (!personId) throw new Error('Bitte eine Person auswählen.')
    await window.api.linkMedia({ mediaId: media.id, personId, region })
    await data.onChanged('Person markiert')
    onClose()
  })
  return (
    <div className="inline-form" role="group" aria-label="Person markieren">
      <p className="hint">Rechteck auf dem Bild aufziehen. Mit der Tastatur: das Rechteck ansteuern, die Pfeiltasten
        verschieben es, mit Umschalt ändern sie die Größe.</p>
      <PersonPicker label="Person" people={data.people} relationships={data.relationships}
        selected={person && displayName(person)} onSelect={onPerson} onClear={() => onPerson('')} />
      {opensToViewers && <p className="hint">Das Bild steht an einer Quelle. Mit dieser Markierung sieht es auch die Rolle „Ansehen“.</p>}
      <FormActions error={error} saving={saving} onSave={save} onClose={onClose} />
    </div>
  )
}

interface MediaViewerProps {
  media: Media
  url?: string
  /** Warum es kein Bild gibt. */
  problem?: string
  onClose: () => void
}

/** Das Bild groß, mit den markierten Personen. Nur mit „MediaContext“ lassen sie sich ändern. */
export function MediaViewer({ media, url, problem, onClose }: MediaViewerProps) {
  const data = useContext(MediaContext)
  const mayEdit = useEditing()
  const dialog = useRef<HTMLDialogElement>(null)
  const draft = useRef<HTMLButtonElement>(null)
  const markButton = useRef<HTMLButtonElement>(null)
  const start = useRef<Point>(undefined)
  /** Offen, solange jemand markiert. */
  const [region, setRegion] = useState<MediaRegion>()
  const [personId, setPersonId] = useState('')
  const marking = region !== undefined
  const wasMarking = useRef(false)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])
  useEffect(() => {
    if (marking) draft.current?.focus()
    else if (wasMarking.current) markButton.current?.focus()
    wasMarking.current = marking
  }, [marking])

  // Ausgeblendete private Personen fehlen in „people“ und damit auch ihr Rechteck.
  const marks = data ? marksOf(data.records.links, media.id).flatMap((mark) => {
    const person = data.people.find(({ id }) => id === mark.personId)
    return person ? [{ mark, name: displayName(person) }] : []
  }) : []

  const close = (): void => dialog.current?.close()
  const openPerson = (id: string): void => {
    close()
    data?.onOpenPerson(id)
  }
  const pointOf = (event: PointerEvent<HTMLDivElement>): Point => {
    const box = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!start.current) return
    const next = regionFrom(start.current, pointOf(event), event.currentTarget.getBoundingClientRect())
    // Ein Klick ohne Ziehen lässt das Rechteck, wie es ist.
    if (next.width >= 0.02 && next.height >= 0.02) setRegion(next)
  }
  function move(event: KeyboardEvent<HTMLButtonElement>) {
    if (!region || !event.key.startsWith('Arrow')) return
    event.preventDefault()
    setRegion(nudge(region, event.key, event.shiftKey))
  }

  async function change(message: string, question: string, action: () => Promise<unknown>) {
    if (!window.confirm(question)) return
    try {
      await action()
      await data?.onChanged(message)
    } catch (error) {
      data?.onError(`Das Bild konnte nicht geändert werden: ${errorMessage(error)}`)
    }
  }
  const unmark = ({ mediaId, personId: marked, fact, detailId, citationId }: Mark, name: string): Promise<void> =>
    change('Markierung entfernt', `Markierung von ${name} entfernen? Die Person bleibt dem Bild zugeordnet.`,
      () => window.api.linkMedia({ mediaId, personId: marked, fact, detailId, citationId, region: null }))
  const unassign = (marked: string, name: string): Promise<void> =>
    change('Zuordnung entfernt',
      `${name} von diesem Bild entfernen? Person, Bild und Belege bleiben erhalten. Ein Porträt aus diesem Bild wird entfernt.`, async () => {
      const portrait = await portraitFrom(marked, media.id)
      if (portrait) await window.api.deletePortrait(portrait.id)
      for (const link of data!.records.links) {
        if (link.mediaId === media.id && link.personId === marked && !link.fact && !link.citationId) {
          await window.api.unlinkMedia(link.id)
        }
      }
    })

  return (
    <dialog ref={dialog} className="media-viewer" aria-label={media.title} onClose={onClose}>
      <div className="media-viewer-head">
        <strong>{media.title}</strong>
        <button type="button" onClick={close}>Schließen</button>
      </div>
      {url ? (
        <div className={marking ? 'media-frame marking' : 'media-frame'}
          onPointerDown={marking ? (event) => {
            if (event.button !== 0) return
            event.preventDefault()
            event.currentTarget.setPointerCapture(event.pointerId)
            start.current = pointOf(event)
          } : undefined}
          onPointerMove={marking ? drag : undefined}
          onPointerUp={marking ? () => { start.current = undefined } : undefined}
          onPointerCancel={marking ? () => { start.current = undefined } : undefined}>
          <img src={url} alt={media.title} draggable={false} />
          {!marking && marks.map(({ mark, name }) => (
            <div key={mark.personId} className="mark-box" style={boxStyle(mark.region)}>
              <button type="button" onClick={() => openPerson(mark.personId)}>{name}</button>
            </div>
          ))}
          {region && <button ref={draft} type="button" className="mark-draft" style={boxStyle(region)} onKeyDown={move}
            aria-label="Rechteck; Pfeiltasten verschieben, mit Umschalt ändern sie die Größe" />}
        </div>
      ) : <p className="hint">{problem ?? 'Vorschau wird geladen …'}</p>}
      {media.notes && <p className="hint multiline">{media.notes}</p>}
      {marks.length > 0 && !marking && (
        <ul className="media-marks" aria-label="Markierte Personen">
          {marks.map(({ mark, name }) => (
            <li key={mark.personId}>
              <button type="button" className="name-button" onClick={() => openPerson(mark.personId)}>{name}</button>
              {mayEdit && <>
                <button type="button" className="link-button" aria-label={`Markierung von ${name} entfernen`}
                  onClick={() => unmark(mark, name)}>Markierung entfernen</button>
                <button type="button" className="link-button" aria-label={`${name} vom Bild entfernen`}
                  onClick={() => unassign(mark.personId, name)}>Person vom Bild entfernen</button>
              </>}
            </li>
          ))}
        </ul>
      )}
      {data && mayEdit && url && (region ? (
        <MarkForm media={media} data={data} personId={personId} onPerson={setPersonId} region={region}
          onClose={() => setRegion(undefined)} />
      ) : (
        <div>
          <button ref={markButton} type="button" onClick={() => {
            setPersonId('')
            setRegion(startRegion)
          }}>Person markieren</button>
        </div>
      ))}
    </dialog>
  )
}
