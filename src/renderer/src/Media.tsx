import { useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import { isPhotoFile, isPicture } from '../../shared/media'
import { paginate } from '../../shared/paging'
import { displayName } from '../../shared/person-name'
import type { Media, MediaLink, MediaPreview, MediaRecords, Person } from '../../shared/types'
import { FormActions, FormHeading, TextField, useSave } from './forms'
import type { OnChanged } from './forms'
import { NotesField } from './Notes'
import { matchesQuery, Pager, SearchField } from './Paging'
import { PortraitDialog } from './PortraitDialog'
import { unlinkWithPortrait } from './usePortraits'
import { OfflinePicturesPanel } from './OfflinePicturesPanel'
import { MediaContext } from './media-context'
import { inAndroidApp, place } from './runtime'
import { UploadContext, useEditing } from './permissions'
import { chooseFile as pickFile } from './choose-file'
import { MediaViewer } from './MediaViewer'
import type { LinkTarget } from '../../shared/media-links'

/** Auf dem Server legt dessen Betreiber den Medienordner fest; allein im Browser gibt es keinen. */
const canChooseFiles = place === 'desktop'

type Owner = { personId: string } | { relationshipId: string }

interface MediaFormProps {
  media: Media
  /** Ordnet das Medium beim Speichern zu; dann lässt sich auch ein vorhandenes auswählen. */
  target?: LinkTarget
  available?: Media[]
  onChanged: OnChanged
  onClose: () => void
}

export function MediaForm({ media, target, available = [], onChanged, onClose }: MediaFormProps) {
  const [draft, setDraft] = useState(media)
  const [existingId, setExistingId] = useState('')
  const [photo, setPhoto] = useState<Uint8Array | null>(null)
  const mayUpload = useContext(UploadContext)
  const { error, saving, run } = useSave()
  const headingId = useId()
  const problem = useMemo(() => error ? { message: error } : null, [error])
  const form = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Neben dem Foto soll auch „Speichern“ zu sehen sein; unten läge es auf dem Handy außerhalb des Bildschirms.
    if (photo) form.current?.scrollIntoView({ block: 'start' })
  }, [photo])
  const change = (changes: Partial<Media>): void => setDraft({ ...draft, ...changes })
  const title = target ? 'Medium hinzufügen' : media.id ? 'Medium bearbeiten' : 'Medium anlegen'

  const chooseFile = (): Promise<void> => run(async () => {
    const file = await window.api.selectMediaFile()
    if (file) change({ file })
  }, true)

  const takePhoto = (chosen: Uint8Array): void => {
    setPhoto(chosen)
    if (!draft.title.trim()) change({ title: `Foto vom ${new Date().toLocaleDateString('de-DE')}` })
  }

  const choosePhoto = (from: 'camera' | 'gallery'): Promise<void> => run(async () => {
    const chosen = await window.phone!.choosePhoto(from)
    if (chosen) takePhoto(chosen)
  }, true)

  const uploadPhoto = (): Promise<void> => run(async () => {
    const file = await pickFile('gallery')
    if (file) takePhoto(new Uint8Array(await file.arrayBuffer()))
  }, true)

  const save = (): Promise<void> => run(async () => {
    let mediaId = existingId
    if (!mediaId) {
      const saved = await (photo ? window.api.addPhoto(draft, photo) : window.api.saveMedia(draft))
      mediaId = saved.id
      if (target || photo) {
        // Schlägt ein weiterer Schritt fehl, legt ein zweiter Versuch das Medium nicht noch einmal an.
        setDraft(saved)
        setPhoto(null)
      }
    }
    if (target) await window.api.linkMedia({ mediaId, ...target })
    await onChanged(target ? 'Medium hinzugefügt' : media.id ? 'Medium geändert' : 'Medium angelegt')
    onClose()
  })

  return (
    <div ref={form} className="inline-form" role="group" aria-labelledby={headingId}>
      <FormHeading id={headingId} title={title} error={problem} saving={saving} onSave={save} onClose={onClose} />
      <div className="form-grid">
        {available.length > 0 && (
          <label className="wide-label">
            Medium
            <select value={existingId} onChange={(event) => setExistingId(event.target.value)}>
              <option value="">Neues Medium …</option>
              {available.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
            </select>
          </label>
        )}
        {!existingId && (
          <>
            {inAndroidApp && !draft.id && (
              <div className="wide-label">
                <div className="person-actions">
                  <button type="button" onClick={() => choosePhoto('camera')}>{photo ? 'Neu aufnehmen' : 'Foto aufnehmen'}</button>
                  <button type="button" onClick={() => choosePhoto('gallery')}>Aus der Galerie</button>
                </div>
                {photo && <PhotoPreview photo={photo} />}
                <p className="hint">Standort und Kameradaten entfernt die App. Das Foto geht an Ihren Server, sobald er erreichbar ist.</p>
              </div>
            )}
            {mayUpload && !draft.id && (
              <div className="wide-label">
                <div className="person-actions">
                  <button type="button" onClick={uploadPhoto}>Bild auswählen</button>
                </div>
                {photo && <PhotoPreview photo={photo} />}
                <p className="hint">Standort und Kameradaten entfernt die App. Übertragen wird das Bild beim Speichern.</p>
              </div>
            )}
            {/* Der Name eines Fotos verbindet es mit der Datei auf dem Server. */}
            {!photo && !isPhotoFile(media.file) && <TextField wide label="Datei" value={draft.file} onChange={(file) => change({ file })} />}
            {canChooseFiles && (
              <div className="wide-label">
                <button type="button" className="link-button" onClick={chooseFile}>Datei auswählen</button>
              </div>
            )}
            <TextField wide label="Titel" value={draft.title} onChange={(value) => change({ title: value })} />
            <NotesField value={draft.notes ?? ''} onChange={(notes) => change({ notes })} />
          </>
        )}
      </div>
      <FormActions error={null} saving={saving} onSave={save} onClose={onClose} />
    </div>
  )
}

function PhotoPreview({ photo }: { photo: Uint8Array }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const reader = new FileReader()
    // Kürzere Adressen auf Blobs verbietet die Sicherheitsrichtlinie der App.
    reader.onload = () => setUrl(String(reader.result))
    reader.readAsDataURL(new Blob([new Uint8Array(photo)], { type: 'image/*' }))
    return () => reader.abort()
  }, [photo])
  return url ? <div className="media-preview"><img src={url} alt="Ausgewähltes Foto" /></div> : null
}

interface PreviewProps {
  media: Media
  folder: string | undefined
  /** Kleines Bild neben einer Angabe; gelesen wird es erst, wenn es sichtbar ist. */
  small?: boolean
  load?: (mediaId: string) => Promise<MediaPreview>
}

export function Preview({ media, folder, small, load }: PreviewProps) {
  const [preview, setPreview] = useState<MediaPreview | null>(null)
  const [open, setOpen] = useState(false)
  const thumb = useRef<HTMLButtonElement>(null)
  const [visible, setVisible] = useState(!small || typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (visible || !thumb.current) return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setVisible(true)
    })
    observer.observe(thumb.current)
    return () => observer.disconnect()
  }, [visible])

  useEffect(() => {
    if (!visible) return
    let current = true
    setPreview(null)
    ;(load ?? window.api.previewMedia)(media.id)
      .catch((error): MediaPreview => ({ problem: errorMessage(error) }))
      .then((result) => {
        if (current) setPreview(result)
      })
    return () => {
      current = false
    }
  }, [media.id, media.file, folder, visible])

  const url = preview && 'url' in preview ? preview.url : undefined
  const problem = preview && 'problem' in preview ? preview.problem : undefined
  const viewer = open && (
    <MediaViewer media={media} url={url} problem={problem} onClose={() => setOpen(false)} />
  )
  if (small) {
    return (
      <>
        <button ref={thumb} type="button" className="media-thumb" aria-label={`${media.title} vergrößern`}
          onClick={() => {
            setVisible(true)
            setOpen(true)
          }}>
          {url ? <img src={url} alt="" /> : media.title}
        </button>
        {viewer}
      </>
    )
  }
  if (!preview) return <p className="hint">Vorschau wird geladen …</p>
  if (problem) return <p className="hint">{problem} ({media.file})</p>
  return (
    <>
      <button type="button" className="media-preview" aria-label={`${media.title} vergrößern`} onClick={() => setOpen(true)}>
        <img src={url} alt={media.title}
          onError={() => setPreview({ problem: 'Die Datei lässt sich nicht darstellen.' })} />
      </button>
      {viewer}
    </>
  )
}

interface MediaOfOwnerProps {
  owner: Owner
  links: MediaLink[] | undefined
  records: MediaRecords
  initiallyOpen?: boolean
  onChanged: OnChanged
  onError: (message: string) => void
}

/** Medien einer Person oder Partnerschaft; Bilder werden erst beim Aufklappen gelesen. */
export function MediaOfOwner(
  { owner, links = [], records, initiallyOpen = false, onChanged, onError }: MediaOfOwnerProps
) {
  const [open, setOpen] = useState(initiallyOpen)
  const [adding, setAdding] = useState(false)
  const mayEdit = useEditing()
  const [editingId, setEditingId] = useState<string | null>(null)
  // Dasselbe Bild kann bei der Person und zugleich an einem Ereignis oder Beleg stehen; hier erscheint es einmal.
  const linked = [...new Map(links.map((link) => [link.mediaId, link])).values()].flatMap((link) => {
    const media = records.media.find((entry) => entry.id === link.mediaId)
    return media ? [{ link, media }] : []
  })
  const linkedIds = new Set(linked.map(({ media }) => media.id))
  const data = useContext(MediaContext)
  /** Ein Porträt gehört zu einer Person, nicht zu einer Partnerschaft. */
  const personId = 'personId' in owner ? owner.personId : undefined
  const [portraitOf, setPortraitOf] = useState<Media>()

  async function unlink(link: MediaLink) {
    try {
      const ids = links.filter(({ mediaId }) => mediaId === link.mediaId).map(({ id }) => id)
      if (!await unlinkWithPortrait(personId, link.mediaId, ids,
        'Dieses Medium hier entfernen? Der Eintrag und die Datei bleiben erhalten.')) return
      await onChanged('Zuordnung entfernt')
    } catch (error) {
      onError(`Zuordnung konnte nicht entfernt werden: ${errorMessage(error)}`)
    }
  }

  return (
    <>
      {linked.length > 0 && (
        <details className="notes" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
          <summary>Medien ({linked.length})</summary>
          {open && linked.map(({ link, media }) => (
            <div key={media.id} className="media-entry">
              {editingId === media.id ? (
                <MediaForm media={media} onChanged={onChanged} onClose={() => setEditingId(null)} />
              ) : (
                <>
                  <p>{[media.title, media.notes].filter(Boolean).join('\n')}</p>
                  <Preview media={media} folder={records.folder} />
                  {mayEdit && <>
                    <button type="button" className="link-button"
                      onClick={() => setEditingId(media.id)}>Medium bearbeiten</button>
                    <button type="button" className="link-button" onClick={() => unlink(link)}>Zuordnung entfernen</button>
                    {data && personId && isPicture(media) && (
                      <button type="button" className="link-button" aria-label={`${media.title} als Porträt verwenden`}
                        onClick={() => setPortraitOf(media)}>Als Porträt verwenden</button>
                    )}
                  </>}
                </>
              )}
            </div>
          ))}
        </details>
      )}
      {data && personId && portraitOf && (
        <PortraitDialog media={portraitOf} personId={personId} data={data} onClose={() => setPortraitOf(undefined)} />
      )}
      {adding ? (
        <MediaForm media={{ id: '', title: '', file: '' }} target={owner}
          available={records.media.filter((entry) => !linkedIds.has(entry.id))}
          onChanged={onChanged} onClose={() => setAdding(false)} />
      ) : mayEdit && (
        <div>
          <button type="button" className="link-button" onClick={() => setAdding(true)}>Medium hinzufügen</button>
        </div>
      )}
    </>
  )
}

interface MediaListProps {
  deletedCount: number
  onShowDeleted: () => void
  records: MediaRecords
  people: Person[]
  onChanged: OnChanged
  onError: (message: string) => void
  onOpenPerson: (personId: string) => void
}

export function MediaList(
  { records: { media, links, folder }, people, deletedCount, onShowDeleted, onChanged, onError, onOpenPerson }: MediaListProps
) {
  const [query, setQuery] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const mayEdit = useEditing()
  /** Leere Kennung beim Anlegen. */
  const [editingId, setEditingId] = useState<string | null>(null)
  const linksOf = (mediaId: string): MediaLink[] => links.filter((link) => link.mediaId === mediaId)
  const personsOf = (mediaId: string): Person[] =>
    [...new Set(linksOf(mediaId).map(({ personId }) => personId))].flatMap((personId) =>
      people.find((person) => person.id === personId) ?? [])
  const found = media.filter((entry) => matchesQuery(query, [
    entry.title, entry.file, entry.notes, ...personsOf(entry.id).map(displayName)
  ]))
  // Jede Vorschau liest eine ganze Bilddatei, deshalb stehen hier weniger Einträge auf einer Seite.
  const page = paginate(found, pageNumber, 12)

  async function chooseFolder() {
    try {
      if (await window.api.selectMediaFolder()) await onChanged('Medienordner geändert')
    } catch (error) {
      onError(`Medienordner konnte nicht geändert werden: ${errorMessage(error)}`)
    }
  }

  async function remove(entry: Media) {
    const consequence = linksOf(entry.id).length === 0 ? '' : ' Es wird auch bei allen zugeordneten Einträgen entfernt.'
    if (!window.confirm(`Medium „${entry.title}“ wirklich löschen?${consequence} Die Datei selbst bleibt erhalten.`)) return
    try {
      await window.api.deleteMedia(entry.id)
      await onChanged('Medium gelöscht', { kind: 'media', id: entry.id })
    } catch (error) {
      onError(`Medium konnte nicht gelöscht werden: ${errorMessage(error)}`)
    }
  }

  return (
    <section className="media-page" aria-labelledby="media-title">
      <h2 id="media-title">Medien ({found.length === media.length ? media.length : `${found.length} von ${media.length}`})</h2>
      {mayEdit && <p className="hint">
        {folder
          ? `Medienordner: ${folder}`
          : canChooseFiles ? 'Liegen Bilder nicht mehr am ursprünglichen Ort, sucht die App sie im Medienordner.'
          : inAndroidApp ? 'Die Bilder kommen von Ihrem Server. Einmal angesehene bleiben verkleinert auf dem Handy, auch für unterwegs.'
          : place === 'browser' ? 'Hier stehen die Angaben zu Ihren Bildern. Die Bilder selbst zeigt die App auf diesem Gerät noch nicht.'
          : 'Bilder zeigt die App, wenn sie im Medienordner des Servers liegen oder hochgeladen wurden.'}
      </p>}
      {inAndroidApp && media.length > 0 && <OfflinePicturesPanel media={media} />}
      {canChooseFiles && mayEdit && (
        <button type="button" className="link-button" onClick={chooseFolder}>Medienordner auswählen</button>
      )}
      {editingId === ''
        ? <MediaForm media={{ id: '', title: '', file: '' }} onChanged={onChanged} onClose={() => setEditingId(null)} />
        : mayEdit && <button type="button" className="link-button" onClick={() => setEditingId('')}>Medium anlegen</button>}
      {deletedCount > 0 && (
        <button type="button" className="link-button" onClick={onShowDeleted}>Gelöschte Medien ({deletedCount})</button>
      )}
      {media.length > 0 && (
        <>
          <div className="list-tools">
            <SearchField label="Medien suchen" placeholder="Titel, Person, Notiz oder Datei" value={query}
              onChange={(value) => {
                setQuery(value)
                setPageNumber(1)
              }} />
          </div>
          {found.length === 0 && <p>Kein Medium passt zur Suche.</p>}
          <ul className="media-grid">
            {page.items.map((entry) => (
              <li key={entry.id}>
                {editingId === entry.id ? (
                  <MediaForm media={entry} onChanged={onChanged} onClose={() => setEditingId(null)} />
                ) : (
                  <>
                    <Preview media={entry} folder={folder} />
                    <strong>{entry.title}</strong>
                    {entry.notes && <p className="hint multiline">{entry.notes}</p>}
                    <div>
                      {personsOf(entry.id).map((person) => (
                        <button key={person.id} type="button" className="link-button"
                          onClick={() => onOpenPerson(person.id)}>{displayName(person)}</button>
                      ))}
                      {linksOf(entry.id).some((link) => link.relationshipId) && <span className="hint">Partnerschaft</span>}
                      {linksOf(entry.id).length === 0 && <span className="hint">Nicht zugeordnet</span>}
                    </div>
                    {mayEdit && <div className="person-actions">
                      <button type="button" onClick={() => setEditingId(entry.id)}>Bearbeiten</button>
                      <button type="button" className="danger" onClick={() => remove(entry)}>Löschen</button>
                    </div>}
                  </>
                )}
              </li>
            ))}
          </ul>
          <Pager page={page} label="Medien" onPage={setPageNumber} />
        </>
      )}
    </section>
  )
}
