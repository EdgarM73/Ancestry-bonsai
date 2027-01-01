import { useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { errorMessage } from '../../shared/error-message'
import { linksAt } from '../../shared/media-links'
import type { LinkTarget } from '../../shared/media-links'
import type { EventRef } from '../../shared/participants'
import type { MediaLink } from '../../shared/types'
import { MediaForm, Preview } from './Media'
import { MediaContext } from './media-context'
import { useEditing } from './permissions'
import { unlinkWithPortrait } from './usePortraits'

const placeOf = (target: LinkTarget): Parameters<typeof linksAt>[1] => {
  if ('sourceId' in target) return { sourceId: target.sourceId }
  if (target.citationId) return { citationId: target.citationId }
  return {
    personId: 'personId' in target ? target.personId : undefined,
    relationshipId: 'relationshipId' in target ? target.relationshipId : undefined,
    fact: target.fact!, detailId: target.detailId
  }
}

/**
 * „Medium hinzufügen“ und die kleinen Bilder einer Stelle. Getrennt, weil an einer Ereigniszeile der Knopf in der Zeile
 * und die Bilder darunter stehen. „label“ unterscheidet gleich beschriftete Knöpfe.
 */
export function useMediaAt(target: LinkTarget | undefined, label: string): { button: ReactNode; content: ReactNode; count: number } {
  const data = useContext(MediaContext)
  const mayEdit = useEditing()
  const [adding, setAdding] = useState(false)
  /** Der benutzte Knopf verschwindet; ohne das Weiterreichen stünde die Tastatur wieder am Anfang der Seite. */
  const addButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  useEffect(() => {
    if (!adding && returnFocus.current && addButton.current) {
      returnFocus.current = false
      addButton.current.focus()
    }
  })
  if (!data || !target) return { button: null, content: null, count: 0 }

  const { records, onChanged, onError } = data
  const shown = linksAt(records.links, placeOf(target)).flatMap((link) => {
    const media = records.media.find((entry) => entry.id === link.mediaId)
    return media ? [{ link, media }] : []
  })
  const here = new Set(shown.map(({ media }) => media.id))

  async function unlink(link: MediaLink) {
    try {
      // Bleibt die Person anders mit dem Bild verbunden, bleibt auch ihr Porträt.
      const last = link.personId && !records.links.some((entry) => entry.id !== link.id
        && entry.mediaId === link.mediaId && entry.personId === link.personId)
      if (!await unlinkWithPortrait(last ? link.personId : undefined, link.mediaId, [link.id],
        'Dieses Medium hier entfernen? Der Eintrag und die Datei bleiben erhalten.')) return
      returnFocus.current = true
      await onChanged('Zuordnung entfernt')
    } catch (error) {
      onError(`Zuordnung konnte nicht entfernt werden: ${errorMessage(error)}`)
    }
  }

  return {
    count: shown.length,
    button: mayEdit && !adding && (
      <button ref={addButton} type="button" className="link-button" aria-label={`${label}: Medium hinzufügen`}
        onClick={() => setAdding(true)}>Medium hinzufügen</button>
    ),
    content: (
      <>
        {shown.length > 0 && (
          <ul className="media-at" aria-label={`Medien: ${label}`}>
            {shown.map(({ link, media }) => (
              <li key={link.id}>
                <Preview media={media} folder={records.folder} small load={data.preview} />
                {mayEdit && <button type="button" className="link-button" aria-label={`${media.title} bei ${label} entfernen`}
                  onClick={() => unlink(link)}>Zuordnung entfernen</button>}
              </li>
            ))}
          </ul>
        )}
        {adding && (
          <MediaForm media={{ id: '', title: '', file: '' }} target={target}
            available={records.media.filter((entry) => !here.has(entry.id))}
            onChanged={onChanged} onClose={() => {
              returnFocus.current = true
              setAdding(false)
            }} />
        )}
      </>
    )
  }
}

/** Ob an einem Ereignis ein Bild hängt; dann zeigen die Seiten seine Zeile auch ohne weitere Angabe. */
export function useHasMedia(): (event: EventRef) => boolean {
  const data = useContext(MediaContext)
  return (event) => data !== null && linksAt(data.records.links, event).length > 0
}

export function MediaAt({ target, label }: { target: LinkTarget; label: string }) {
  const { button, content } = useMediaAt(target, label)
  return <>{content}{button && <div>{button}</div>}</>
}
