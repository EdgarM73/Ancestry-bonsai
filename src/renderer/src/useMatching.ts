import { useEffect, useState } from 'react'
import type { MatchStatus } from '../../shared/types'

const [idleMs, uploadingMs] = [60_000, 1000]

/** Fragt regelmäßig nach dem Stand; der Hauptprozess erkundigt sich dabei selbst höchstens stündlich beim Server. */
export function useMatching(enabled: boolean) {
  const [status, setStatus] = useState<MatchStatus | null>(null)
  /** So viele Neuigkeiten waren es, als der Nutzer den Hinweis ausgeblendet hat. */
  const [postponed, setPostponed] = useState(0)

  async function reload(): Promise<void> {
    if (!enabled) return
    const next = await window.api.getMatchStatus()
    if (next.news === 0) setPostponed(0)
    // Ohne Änderung bleibt es beim selben Objekt, sonst zeichnete sich die ganze App jedes Mal neu.
    setStatus((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next)
  }

  const isUploading = Boolean(status?.progress)
  useEffect(() => {
    if (!enabled) return
    // Ein Fehler steht schon im Protokoll; der nächste Versuch folgt.
    const update = (): void => void reload().catch(() => {})
    update()
    // Die Antwort des Austauschservers ist beim ersten Mal noch unterwegs.
    const soon = setTimeout(update, 5000)
    const timer = setInterval(update, isUploading ? uploadingMs : idleMs)
    return () => {
      clearTimeout(soon)
      clearInterval(timer)
    }
  }, [enabled, isUploading])

  const news = status?.news ?? 0
  return { status, setStatus, reload, news: news > postponed ? news : 0, postpone: () => setPostponed(news) }
}
