import { useEffect, useRef, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { Media, OfflinePictures } from '../../shared/types'

const megabytes = (bytes: number): string =>
  `${(bytes / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`

/** Lädt die Bilder des Servers für unterwegs auf das Handy; nur in der Android-App. */
export function OfflinePicturesPanel({ media }: { media: Media[] }) {
  const [pictures, setPictures] = useState<OfflinePictures | null>(null)
  const [done, setDone] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const stopped = useRef(false)

  const refresh = async (): Promise<OfflinePictures> => {
    const current = await window.api.getOfflinePictures()
    setPictures(current)
    return current
  }

  useEffect(() => {
    // Wer die Seite verlässt, will nicht im Hintergrund weiterladen.
    stopped.current = false
    refresh().catch((error) => setMessage(errorMessage(error)))
    return () => {
      stopped.current = true
    }
  }, [media])

  // Gesendet wird im Hintergrund; ohne Nachsehen bliebe die Zahl stehen.
  const waiting = pictures?.waiting ?? 0
  useEffect(() => {
    if (waiting === 0) return
    const timer = setInterval(() => void refresh().catch(() => undefined), 5000)
    return () => clearInterval(timer)
  }, [waiting])

  async function keepAll() {
    stopped.current = false
    setMessage('')
    try {
      const { missing } = await refresh()
      let failed = 0
      for (const [index, id] of missing.entries()) {
        if (stopped.current) break
        setDone(index)
        if ((await window.api.keepPicture(id)).problem) failed++
      }
      if (failed > 0) setMessage(`Nicht verfügbar: ${failed}. Der Grund steht beim jeweiligen Medium.`)
    } catch (error) {
      setMessage(`Das Laden wurde unterbrochen: ${errorMessage(error)}`)
    } finally {
      setDone(null)
      await refresh().catch(() => undefined)
    }
  }

  async function clear() {
    if (!window.confirm('Alle gespeicherten Bilder vom Handy entfernen? Auf dem Server bleiben sie erhalten.')) return
    try {
      await window.api.clearOfflinePictures()
      setMessage('Bilder vom Handy entfernt')
      await refresh()
    } catch (error) {
      setMessage(errorMessage(error))
    }
  }

  if (!pictures) return message ? <p className="hint" role="status">{message}</p> : null
  return (
    <div role="group" aria-label="Bilder für unterwegs">
      <p className="hint" role="status">
        {done === null ? `Bilder auf dem Handy: ${pictures.stored} (${megabytes(pictures.bytes)}), Medien ohne Bild auf dem Handy: ${pictures.missing.length}`
          : `Bild ${done + 1} von ${pictures.missing.length} wird geladen …`}
        {message && <><br />{message}</>}
      </p>
      {waiting > 0 && <p className="hint" role="status">
        Fotos, die noch auf den Server warten: {waiting}. Bis dahin gibt es sie nur auf diesem Handy und in keiner Sicherung.
        {pictures.waitingReason && <><br />{pictures.waitingReason}</>}
      </p>}
      <div className="person-actions">
        {done !== null ? <button type="button" onClick={() => { stopped.current = true }}>Anhalten</button> : <>
          {pictures.missing.length > 0 && <button type="button" onClick={keepAll}>Fehlende Bilder herunterladen</button>}
          {pictures.stored > 0 && <button type="button" onClick={clear}>Bilder vom Handy entfernen</button>}
        </>}
      </div>
    </div>
  )
}
