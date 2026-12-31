import { placeAccuracyLabels } from '../../shared/life-event'
import type { LifeEvent, PlaceAccuracy } from '../../shared/types'
import { DateField } from './DateField'
import { PlaceInput } from './PlaceInput'

interface LifeEventFieldsProps {
  label: string
  dateLabel: string
  placeLabel: string
  descriptionLabel: string
  value: LifeEvent | undefined
  /** Hinweis aus dem Vergleich des Datums mit anderen Angaben. */
  dateProblem?: string
  onChange: (value: LifeEvent | undefined) => void
}

interface PlaceAccuracyFieldProps {
  /** Bezeichnung des Ortes, zum Beispiel „Sterbeort“. */
  placeLabel: string
  place: string | undefined
  value: PlaceAccuracy | undefined
  onChange: (value: PlaceAccuracy | undefined) => void
}

/** Erscheint erst, wenn ein Ort eingetragen ist. */
export function PlaceAccuracyField({ placeLabel, place, value, onChange }: PlaceAccuracyFieldProps) {
  if (!place?.trim()) return null
  return (
    <label>
      {`Genauigkeit (${placeLabel})`}
      <select value={value ?? ''} onChange={(event) => onChange(event.target.value as PlaceAccuracy || undefined)}>
        <option value="">Genau oder keine Angabe</option>
        {Object.entries(placeAccuracyLabels).map(([accuracy, label]) => (
          <option key={accuracy} value={accuracy}>{label[0].toUpperCase() + label.slice(1)}</option>
        ))}
      </select>
    </label>
  )
}

/** Kontrollkästchen für das Ereignis; die Angaben dazu erscheinen erst danach und sind freiwillig. */
export function LifeEventFields({
  label, dateLabel, placeLabel, descriptionLabel, value, dateProblem, onChange
}: LifeEventFieldsProps) {
  return (
    <>
      <label className="checkbox-label">
        <input type="checkbox" checked={value !== undefined}
          onChange={(event) => onChange(event.target.checked ? {} : undefined)} />
        {label}
      </label>
      {value && (
        <>
          <DateField label={dateLabel} value={value.date} problem={dateProblem}
            onChange={(date) => onChange({ ...value, date })} />
          <label>
            {placeLabel}
            <PlaceInput value={value.place} onChange={(place) => onChange({ ...value, place })} />
          </label>
          <PlaceAccuracyField placeLabel={placeLabel} place={value.place} value={value.placeAccuracy}
            onChange={(placeAccuracy) => onChange({ ...value, placeAccuracy })} />
          <label className="wide-label">
            {descriptionLabel}
            <input value={value.description ?? ''}
              onChange={(event) => onChange({ ...value, description: event.target.value })} />
          </label>
        </>
      )}
    </>
  )
}
