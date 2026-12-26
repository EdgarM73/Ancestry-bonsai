import { useEffect, useRef, useState } from 'react'
import type { AiAccessStatus } from '../../shared/types'
import { formSelector } from './form-selector'

const intervalMs = 3000

/**
 * Fragt regelmäßig nach neuen Vorschlägen und Änderungen, denn ein KI-Programm meldet sich von selbst.
 * „onChanged“ erfährt, ob dabei gerade ein Formular offen war.
 */
export function useAiAccess(enabled: boolean, onChanged: (editing: boolean) => void) {
  const [status, setStatus] = useState<AiAccessStatus | null>(null)
  /** Der jüngste Vorschlag, dessen Hinweis der Nutzer schon ausgeblendet hat. */
  const [postponed, setPostponed] = useState<string | null>(null)
  const seenChanges = useRef(0)
  const changed = useRef(onChanged)
  changed.current = onChanged

  async function reload(): Promise<void> {
    if (!enabled) return
    const editing = document.querySelector(formSelector) !== null
    const next = await window.api.getAiAccess(editing)
    const changes = next.changes ?? 0
    if (changes !== seenChanges.current) {
      seenChanges.current = changes
      changed.current(editing)
    }
    // Ohne Änderung bleibt es beim selben Objekt, sonst zeichnete sich die ganze App alle paar Sekunden neu.
    setStatus((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next)
  }

  useEffect(() => {
    if (!enabled) return
    // Ein Fehler steht schon im Protokoll; der nächste Versuch folgt gleich.
    const update = (): void => void reload().catch(() => {})
    update()
    const timer = setInterval(update, intervalMs)
    return () => clearInterval(timer)
  }, [enabled])

  const newest = status?.proposals.at(-1)
  return {
    status, setStatus, reload,
    news: newest && newest.id !== postponed ? newest : undefined,
    postpone: () => setPostponed(newest?.id ?? null)
  }
}
