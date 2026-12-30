import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { SyncStatus } from '../../shared/types'
import { formSelector } from './form-selector'

const afterSaveMs = 3000
const intervalMs = 60 * 1000

interface SyncOptions {
  enabled: boolean
  /** Im Hintergrund ruhen die Zeitgeber eines Handys; dann zählt auch das Öffnen und Verlassen der App. */
  onVisibility: boolean
  /** Wird gesperrt, während sich der Bestand ändert. */
  root: RefObject<HTMLElement | null>
  /** Lädt alle Angaben neu. */
  onApplied: () => Promise<void>
  onStatus: (status: string) => void
}

export function useSync({ enabled, onVisibility, root, onApplied, onStatus }: SyncOptions) {
  const [status, setStatus] = useState<SyncStatus | null>(null)
  /** Ändert sich, wenn die Liste der Widersprüche veraltet ist. */
  const [revision, setRevision] = useState(0)
  const running = useRef(false)
  const again = useRef(false)
  const wanted = useRef(false)
  /** Die Änderungen, die der Nutzer erst einmal nicht übernehmen wollte. */
  const [postponed, setPostponed] = useState<string | null>(null)

  /** Sperrt die Oberfläche, damit bis zum Neuladen niemand mit alten Angaben weiterarbeitet. */
  async function locked<T>(action: () => Promise<T>): Promise<T> {
    const element = root.current
    const focused = document.activeElement
    if (element) element.inert = true
    try {
      return await action()
    } finally {
      if (element) element.inert = false
      if (focused instanceof HTMLElement && focused.isConnected) focused.focus({ preventScroll: true })
    }
  }

  /** Sucht nach Änderungen. Übernommen werden sie nur mit „apply“, also nach Zustimmung. */
  async function run(apply = false): Promise<void> {
    if (!enabled) return
    if (running.current) {
      again.current = true
      wanted.current ||= apply
      return
    }
    running.current = true
    try {
      let next = await window.api.checkSync()
      if (apply && next.incoming > 0 && document.querySelector(formSelector)) {
        onStatus('Bitte zuerst das offene Formular speichern oder schließen')
      } else if (apply && next.incoming > 0) {
        next = await locked(async () => {
          const applied = await window.api.applySync()
          // Neu geladene Angaben lösen den nächsten Durchlauf aus; nach einem Fehler liefe er sonst ohne Ende.
          if (applied.state === 'ready') await onApplied()
          return applied
        })
        if (next.state === 'ready') {
          setRevision((value) => value + 1)
          onStatus('Änderungen anderer Geräte übernommen')
        }
      }
      setStatus(next)
    } catch (error) {
      onStatus(`Abgleich fehlgeschlagen: ${errorMessage(error)}`)
    } finally {
      running.current = false
      if (again.current) {
        const applyNext = wanted.current
        again.current = false
        wanted.current = false
        void run(applyNext)
      }
    }
  }

  const latest = useRef(run)
  latest.current = run
  useEffect(() => {
    if (!enabled) return
    const timer = setInterval(() => void latest.current(), intervalMs)
    return () => clearInterval(timer)
  }, [enabled])
  useEffect(() => {
    if (!enabled || !onVisibility) return
    const check = (): void => void latest.current()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [enabled, onVisibility])

  const offer = status?.offer
  const question = offer && offer.id !== postponed ? offer : undefined
  return {
    status, setStatus, revision, run, locked, afterSaveMs, question,
    postpone: () => setPostponed(offer?.id ?? null)
  }
}
