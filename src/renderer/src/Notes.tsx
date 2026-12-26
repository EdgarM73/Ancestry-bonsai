/** Eingeklappte Anzeige in Listen; Zeilenumbrüche bleiben erhalten. */
export function Notes({ text }: { text: string | undefined }) {
  if (!text) return null
  return (
    <details className="notes">
      <summary>Notizen</summary>
      <p>{text}</p>
    </details>
  )
}

interface NotesFieldProps {
  label?: string
  value: string
  onChange: (value: string) => void
}

export function NotesField({ label = 'Notizen', value, onChange }: NotesFieldProps) {
  return (
    <label className="wide-label">
      {label}
      <textarea rows={4} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}
