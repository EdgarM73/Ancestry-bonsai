import { useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { Paper } from '../../shared/print-layout'
import type { PrivatePeople } from '../../shared/private-people'
import type { PrintKind } from '../../shared/types'

/** Nur Desktop; sonst druckt der Browser. */
export interface DesktopPrinter {
  print: (paper: Paper, landscape: boolean) => Promise<boolean>
  savePdf: (kind: PrintKind) => Promise<string | null>
}

/** Druckt die offene Seite oder speichert sie als PDF und meldet den Ausgang. */
export function usePrinting(desktop: DesktopPrinter | undefined, onStatus: (status: string) => void) {
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<string>, failure: string) {
    setBusy(true)
    try {
      onStatus(await action())
    } catch (error) {
      onStatus(`${failure} fehlgeschlagen: ${errorMessage(error)}`)
    } finally {
      setBusy(false)
    }
  }

  return {
    busy,
    print(paper: Paper, landscape: boolean): void {
      if (!desktop) {
        window.print()
        return
      }
      void run(async () => await desktop.print(paper, landscape) ? 'Zum Drucker geschickt' : 'Drucken abgebrochen', 'Drucken')
    },
    savePdf(kind: PrintKind): void {
      onStatus('PDF wird gespeichert …')
      void run(async () => await desktop!.savePdf(kind) ? 'PDF gespeichert' : 'Speichern abgebrochen', 'Speichern')
    }
  }
}

export function PrivatePeopleField({ count, value, onChange }: {
  count: number
  value: PrivatePeople
  onChange: (value: PrivatePeople) => void
}) {
  return (
    <label>
      Private Personen ({count})
      <select value={value} onChange={(event) => onChange(event.target.value as PrivatePeople)}>
        <option value="exclude">Weglassen</option>
        <option value="replace">Durch „Privat“ ersetzen</option>
        <option value="include">Mit allen Angaben drucken</option>
      </select>
    </label>
  )
}

export function PrivatePeopleWarnings({ count, value, namesPrivate }: {
  count: number
  value: PrivatePeople
  /** Der Titel nennt eine geschützte Person. */
  namesPrivate: boolean
}) {
  return (
    <>
      {value === 'include' && count > 0 && (
        <p role="alert" className="field-error">
          {count} als privat gekennzeichnete {count === 1 ? 'Person wird' : 'Personen werden'} mit allen
          Angaben gedruckt.
        </p>
      )}
      {namesPrivate && (
        <p role="alert" className="field-error">Der Titel nennt eine private Person. Er steht so auch auf dem Papier.</p>
      )}
    </>
  )
}
