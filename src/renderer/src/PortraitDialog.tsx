import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { marksOf } from '../../shared/media-links'
import type { Media, Portrait } from '../../shared/types'
import { FormActions, useSave } from './forms'
import type { MediaData } from './media-context'
import { useEditing } from './permissions'
import { cutPortrait, nudgeSquare, squareFrom, startSquare } from './portrait'
import type { Square } from './portrait'
import type { Point } from './region'

const percent = (value: number): string => `${Number((value * 100).toFixed(4))}%`

/** Das Porträt einer Person beim Namen. */
export function PersonPortrait({ portrait, name, onRemove }: { portrait: Portrait; name: string; onRemove: () => void }) {
  const mayEdit = useEditing()
  return (
    <div className="person-portrait">
      <img src={portrait.url} alt={`Porträt von ${name}`} />
      {mayEdit && <button type="button" className="link-button" onClick={onRemove}>Porträt entfernen</button>}
    </div>
  )
}

interface PortraitDialogProps {
  media: Media
  personId: string
  data: MediaData
  onClose: () => void
}

/** Wählt den quadratischen Ausschnitt eines Bildes. */
export function PortraitDialog({ media, personId, data, onClose }: PortraitDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const draft = useRef<HTMLButtonElement>(null)
  const start = useRef<Point>(undefined)
  const { error, saving, run } = useSave()
  const [url, setUrl] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const [image, setImage] = useState<{ width: number; height: number }>()
  const [square, setSquare] = useState<Square>()

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    let current = true
    ;(data.preview ?? window.api.previewMedia)(media.id).then((preview) => {
      if (!current) return
      if ('url' in preview) setUrl(preview.url)
      else setProblem(preview.problem)
    }, () => { if (current) setProblem('Das Bild lässt sich nicht laden.') })
    return () => {
      current = false
    }
  }, [media.id])
  useEffect(() => {
    if (image) draft.current?.focus()
  }, [image])

  const close = (): void => dialog.current?.close()
  const pointOf = (event: PointerEvent<HTMLDivElement>): Point => {
    const box = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!start.current) return
    const next = squareFrom(start.current, pointOf(event), event.currentTarget.getBoundingClientRect())
    // Ein Klick ohne Ziehen lässt das Quadrat, wie es ist.
    if (next.size >= 0.05) setSquare(next)
  }
  function move(event: KeyboardEvent<HTMLButtonElement>) {
    if (!square || !image || !event.key.startsWith('Arrow')) return
    event.preventDefault()
    setSquare(nudgeSquare(square, event.key, event.shiftKey, image))
  }
  const save = (): Promise<void> => run(async () => {
    if (!url || !square) throw new Error('Das Bild ist noch nicht geladen.')
    const { x, y, size } = square
    await window.api.savePortrait({ personId, mediaId: media.id, x, y, size, url: await cutPortrait(url, square) })
    await data.onChanged('Porträt gespeichert')
    close()
  })

  // Breite und Höhe des Quadrats als Anteil des Bildes.
  const short = image ? Math.min(image.width, image.height) : 0
  const box = image && square ? { width: square.size * short / image.width, height: square.size * short / image.height } : undefined

  return (
    <dialog ref={dialog} className="media-viewer portrait-dialog" aria-label={`Porträt aus ${media.title}`} onClose={onClose}>
      <div className="media-viewer-head">
        <strong>Porträt aus {media.title}</strong>
        <button type="button" onClick={close}>Schließen</button>
      </div>
      {url ? (
        <div className="media-frame marking"
          onPointerDown={(event) => {
            if (event.button !== 0) return
            event.preventDefault()
            event.currentTarget.setPointerCapture(event.pointerId)
            start.current = pointOf(event)
          }}
          onPointerMove={drag}
          onPointerUp={() => { start.current = undefined }}
          onPointerCancel={() => { start.current = undefined }}>
          <img src={url} alt={media.title} draggable={false} onError={() => {
            setUrl(undefined)
            setProblem('Die Datei lässt sich nicht darstellen.')
          }} onLoad={(event) => {
            const loaded = { width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight }
            setImage(loaded)
            setSquare(startSquare(loaded, marksOf(data.records.links, media.id).find((mark) => mark.personId === personId)?.region))
          }} />
          {square && box && <button ref={draft} type="button" className="mark-draft" onKeyDown={move}
            style={{ left: percent(square.x), top: percent(square.y), width: percent(box.width), height: percent(box.height) }}
            aria-label="Ausschnitt; Pfeiltasten verschieben, mit Umschalt ändern sie die Größe" />}
        </div>
      ) : <p className="hint">{problem ?? 'Vorschau wird geladen …'}</p>}
      <div className="inline-form" role="group" aria-label="Porträt speichern">
        <p className="hint">Quadrat auf dem Bild aufziehen. Mit der Tastatur: den Ausschnitt ansteuern, die Pfeiltasten
          verschieben ihn, mit Umschalt ändern sie die Größe.</p>
        <div className="portrait-footer">
          {url && square && box && (
            <div className="portrait-preview" aria-hidden="true">
              <img src={url} alt="" style={{
                width: percent(1 / box.width), left: percent(-square.x / box.width), top: percent(-square.y / box.height)
              }} />
            </div>
          )}
          <div>
            <FormActions error={error} saving={saving} onSave={save} onClose={close} />
          </div>
        </div>
      </div>
    </dialog>
  )
}
