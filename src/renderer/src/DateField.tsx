import { useId } from 'react'
import { dateProblem } from '../../shared/date-check'

interface DateFieldProps {
  label: string
  value: string | undefined
  onChange: (value: string) => void
  /** Hinweis aus dem Vergleich mit anderen Angaben, zum Beispiel „Tod vor der Geburt“. */
  problem?: string
}

/** Freies Datumsfeld. Der Hinweis nimmt den Platz des Beispiels ein, damit beim Speichern nichts verrutscht. */
export function DateField({ label, value, onChange, problem }: DateFieldProps) {
  const id = useId()
  const warning = dateProblem(value) ?? problem
  return (
    <div className="date-field">
      <label>
        {label}
        <input value={value ?? ''} aria-describedby={id} onChange={(event) => onChange(event.target.value)} />
      </label>
      <p id={id} role="status" className={warning ? 'field-warning' : 'hint'}>
        {warning ?? 'Zum Beispiel 12.3.1900, 1900 oder um 1900'}
      </p>
    </div>
  )
}
