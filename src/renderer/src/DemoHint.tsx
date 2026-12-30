import { useEffect, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import { changedEvent, getSession, selectDemoTree } from './server-api'
import type { Session } from './server-api'

interface DemoHintProps {
  session: Session
  /** Fragt vor dem Wechsel nach nicht gespeicherten Eingaben. */
  mayLeave: () => boolean
  onStatus: (status: string) => void
}

export function DemoHint({ session, mayLeave, onStatus }: DemoHintProps) {
  const { demoTrees } = session
  const [current, setCurrent] = useState(session.demoTree)
  const [busy, setBusy] = useState(false)

  // Ein anderer Tab desselben Besuchers kann gewechselt haben.
  useEffect(() => {
    if (!demoTrees) return
    const reload = (): void => void getSession().then(({ demoTree }) => setCurrent(demoTree)).catch(() => undefined)
    window.addEventListener(changedEvent, reload)
    return () => window.removeEventListener(changedEvent, reload)
  }, [])

  async function choose(id: string) {
    if (!mayLeave()) return
    setBusy(true)
    try {
      if (await selectDemoTree(id, false) === 'changed') {
        if (!window.confirm('Ihre Änderungen in der Demo gehen beim Wechsel verloren. Trotzdem wechseln?')) return
        await selectDemoTree(id, true)
      }
      // Suche, Auswahl und Verlauf gehören zum vorigen Stammbaum.
      window.location.reload()
    } catch (error) {
      onStatus(`Stammbaum konnte nicht gewechselt werden: ${errorMessage(error)}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="hint demo-hint">
      <p>
        Dies ist eine Demo mit erfundenen Figuren. Sie arbeiten auf Ihrer eigenen Kopie und können alles ausprobieren.
        Nach einer Stunde ohne Nutzung wird sie gelöscht. Bitte keine echten Angaben eintragen.
      </p>
      {demoTrees && (
        <label>
          <span>Stammbaum der Demo</span>
          <select value={current} disabled={busy} onChange={(event) => void choose(event.target.value)}>
            {demoTrees.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      )}
    </div>
  )
}
