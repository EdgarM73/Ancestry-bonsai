import { useEffect, useRef, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { DeletedRecord } from '../../shared/types'

/** Lädt die geänderten Einträge neu und zeigt die Meldung an. */
/** Nach dem Löschen nennt undo den Eintrag, der sich gleich wieder zurückholen lässt. */
export type OnChanged = (message: string, undo?: Pick<DeletedRecord, 'kind' | 'id'>) => Promise<void>

interface TextFieldProps {
  label: string
  value: string | undefined
  wide?: boolean
  onChange: (value: string) => void
}

export function TextField({ label, value, wide, onChange }: TextFieldProps) {
  return (
    <label className={wide ? 'wide-label' : undefined}>
      {label}
      <input value={value ?? ''} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

interface FormActionsProps {
  error: string | null
  saving: boolean
  onSave: () => void
  onClose: () => void
}

export function FormActions({ error, saving, onSave, onClose }: FormActionsProps) {
  return (
    <>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" onClick={onClose}>Abbrechen</button>
        <button type="button" className="primary" disabled={saving} onClick={onSave}>Speichern</button>
      </div>
    </>
  )
}

/** Jeder Versuch ist ein neues Objekt, damit auch dieselbe Meldung wieder ins Bild rückt. */
export interface FormError {
  message: string
}

interface FormHeadingProps {
  id: string
  title: string
  error: FormError | null
  errorId?: string
  saving?: boolean
  onSave: () => void
  onClose: () => void
}

/** Kopf langer Formulare: Speichern und Abbrechen, ohne ans Ende zu blättern. */
export function FormHeading({ id, title, error, errorId, saving, onSave, onClose }: FormHeadingProps) {
  const message = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (error) message.current?.scrollIntoView({ block: 'center' })
  }, [error])
  return (
    <>
      <div className="page-heading form-heading">
        <h2 id={id}>{title}</h2>
        <div className="person-actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button type="button" className="primary" disabled={saving} onClick={onSave}>Speichern</button>
        </div>
      </div>
      {error && <p ref={message} id={errorId} className="field-error" role="alert">{error.message}</p>}
    </>
  )
}

/** Mit staysOpen lässt sich das Formular nach der Aktion weiter benutzen. */
type Run = (action: () => Promise<void>, staysOpen?: boolean) => Promise<void>

/** Verhindert doppeltes Speichern und zeigt Fehler im Formular statt nur in der Kopfzeile. */
export function useSave(): { error: string | null; saving: boolean; run: Run } {
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const run: Run = async (action, staysOpen = false) => {
    setSaving(true)
    setError(null)
    try {
      await action()
      if (staysOpen) setSaving(false)
    } catch (caught) {
      setError(errorMessage(caught))
      setSaving(false)
    }
  }
  return { error, saving, run }
}
