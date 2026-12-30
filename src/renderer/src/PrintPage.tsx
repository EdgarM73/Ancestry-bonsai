import { useMemo, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import { displayName } from '../../shared/person-name'
import { manySheets, planPrint, readableScale, suggestSize, type Paper, type PrintPlan, type PrintSize } from '../../shared/print-layout'
import { countGroups, protectPeople, type PrivatePeople } from '../../shared/private-people'
import type { AppSettings, Person, Relationship } from '../../shared/types'
import { PrintSheets, treeContent, treeSize } from './PrintSheets'
import { layoutFamilyTree, limitPeople, selectVisible, type TreeState } from './tree-layout'
import { toMillimetres, usePageSize } from './usePageSize'

interface PrintPageProps {
  people: Person[]
  relationships: Relationship[]
  /** Ansicht des Baums; gedruckt wird derselbe Ausschnitt. */
  tree: TreeState
  selectedPersonId: string | null
  settings: AppSettings
  /** Nur Desktop; sonst druckt der Browser. */
  desktop?: {
    print: (paper: Paper, landscape: boolean) => Promise<boolean>
    savePdf: () => Promise<string | null>
  }
  onStatus: (status: string) => void
}

const modeNames: Record<TreeState['mode'], string> = {
  all: 'Gesamter Stammbaum', near: 'Nahe Familie', ancestors: 'Ahnen', descendants: 'Nachkommen'
}

const percent = (scale: number): string => `${Math.floor(scale * 100)} %`
const countPeople = (count: number): string => `${count} ${count === 1 ? 'Person' : 'Personen'}`

/** Zum Beispiel „Nahe Familie von Anna Beispiel, 2 Schritte“; „name“ fehlt bei geschützten Personen. */
function describeSection({ mode, steps, collapsedRootId }: TreeState, selected: Person | undefined, name: string | undefined): string {
  const [one, many] = mode === 'near' ? ['Schritt', 'Schritte'] : ['Generation', 'Generationen']
  return [
    mode === 'all' || !selected ? modeNames.all : `${modeNames[mode]} ${name ? `von ${name}` : 'einer privaten Person'}`,
    mode !== 'all' && selected && steps > 0 && `${steps} ${steps === 1 ? one : many}`,
    collapsedRootId && 'ein Zweig ausgeblendet'
  ].filter(Boolean).join(', ')
}

function describeSheets({ page, landscape, scale, sheets }: PrintPlan, paper: Paper, size: PrintSize): string {
  const reduced = scale < 1 ? `, verkleinert auf ${percent(scale)}` : ''
  if (size === 'large') {
    const [width, height] = [page.width, page.height].map((edge) => Math.round(toMillimetres(edge) / 10))
    return `1 Blatt, ${width} × ${height} cm${reduced}`
  }
  const format = `${paper} ${landscape ? 'quer' : 'hoch'}`
  return sheets.length === 1 ? `1 Blatt ${format}${reduced}` : `${sheets.length} Blätter ${format}, zum Zusammenkleben`
}

export function PrintPage({ people, relationships, tree, selectedPersonId, settings, desktop, onStatus }: PrintPageProps) {
  const [paper, setPaper] = useState<Paper>('A4')
  /** Ohne eigene Wahl der Vorschlag der App. */
  const [chosenSize, setChosenSize] = useState<PrintSize | null>(null)
  const [ownTitle, setOwnTitle] = useState<string | null>(null)
  const [privatePeople, setPrivatePeople] = useState<PrivatePeople>(settings.exportPrivatePeople)
  const [busy, setBusy] = useState(false)

  const visible = useMemo(() => selectVisible(people, relationships, tree, selectedPersonId),
    [people, relationships, tree, selectedPersonId])
  const shown = useMemo(() => limitPeople(visible, relationships, selectedPersonId), [visible, relationships, selectedPersonId])
  const privateCount = shown.filter((person) => person.private).length
  const { printed, layout, content, measured, splits } = useMemo(() => {
    const printed = protectPeople(shown, privatePeople)
    const ids = new Set(printed.map(({ id }) => id))
    const layout = layoutFamilyTree(printed, relationships.filter(({ fromPersonId, toPersonId }) =>
      ids.has(fromPersonId) && ids.has(toPersonId)))
    const content = treeContent(layout)
    return {
      printed, layout, content, measured: treeSize(layout, content),
      splits: countGroups(printed, relationships) > countGroups(shown, relationships, (person) => !person.private)
    }
  }, [shown, relationships, privatePeople])
  const size = chosenSize ?? suggestSize(measured, paper)
  const plan = useMemo(() => planPrint(measured, content, paper, size), [measured, content, paper, size])

  const selected = tree.mode === 'all' ? undefined : people.find(({ id }) => id === selectedPersonId)
  // Der Name stünde sonst trotz Weglassen auf jedem Blatt und in den Eigenschaften des PDFs.
  const name = selected && (!selected.private || privatePeople === 'include') ? displayName(selected) : undefined
  const title = ownTitle ?? (name ? `${modeNames[tree.mode]} von ${name}` : 'Stammbaum')
  usePageSize(plan.page, title.trim() || 'Stammbaum')

  const namesPrivate = privatePeople !== 'include' && shown.some((person) =>
    person.private && title.toLowerCase().includes(displayName(person).toLowerCase()))

  function choosePrivatePeople(next: PrivatePeople) {
    // Ein geänderter Titel kann noch den Namen aus der Vorgabe enthalten.
    if (privatePeople === 'include' && next !== 'include') setOwnTitle(null)
    setPrivatePeople(next)
  }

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

  function savePdf() {
    onStatus('PDF wird gespeichert …')
    void run(async () => await desktop!.savePdf() ? 'PDF gespeichert' : 'Speichern abgebrochen', 'Speichern')
  }

  function print() {
    if (!desktop) {
      window.print()
      return
    }
    void run(async () => await desktop.print(paper, plan.landscape) ? 'Zum Drucker geschickt' : 'Drucken abgebrochen', 'Drucken')
  }

  const empty = printed.length === 0
  return (
    <div className="print-page">
      <section className="import-panel" aria-labelledby="print-title">
        <h2 id="print-title">Stammbaum drucken</h2>
        <p>
          {describeSection(tree, selected, name)} · {countPeople(printed.length)}<br />
          <span className="hint">Einen anderen Ausschnitt stellen Sie im Stammbaum unter „Ansicht“ ein.</span>
        </p>
        <div className="form-grid">
          <label>
            Titel
            <input value={title} maxLength={100} onChange={(event) => setOwnTitle(event.target.value)} />
          </label>
          <label>
            Papier
            <select value={paper} disabled={size === 'large'} onChange={(event) => setPaper(event.target.value as Paper)}>
              <option value="A4">A4</option>
              <option value="A3">A3</option>
            </select>
          </label>
          <label>
            Größe
            <select value={size} onChange={(event) => setChosenSize(event.target.value as PrintSize)}>
              <option value="fit">Auf ein Blatt</option>
              <option value="tiles">Gut lesbar, mehrere Blätter</option>
              {desktop && <option value="large">Ein großes Blatt (PDF)</option>}
            </select>
          </label>
          {privateCount > 0 && (
            <label>
              Private Personen ({privateCount})
              <select value={privatePeople} onChange={(event) => choosePrivatePeople(event.target.value as PrivatePeople)}>
                <option value="exclude">Weglassen</option>
                <option value="replace">Durch „Privat“ ersetzen</option>
                <option value="include">Mit allen Angaben drucken</option>
              </select>
            </label>
          )}
        </div>
        {privatePeople === 'include' && privateCount > 0 && (
          <p role="alert" className="field-error">
            {privateCount} als privat gekennzeichnete {privateCount === 1 ? 'Person wird' : 'Personen werden'} mit allen
            Angaben gedruckt.
          </p>
        )}
        {namesPrivate && (
          <p role="alert" className="field-error">Der Titel nennt eine private Person. Er steht so auch auf dem Papier.</p>
        )}
        {splits && (
          <p className="field-warning">
            Ohne die privaten Personen zerfällt der Baum in mehrere Teile. Mit „Durch ‚Privat‘ ersetzen“ bleibt er zusammen.
          </p>
        )}
        {visible.length > shown.length && (
          <p className="field-warning">
            Gedruckt werden wie im Baum höchstens {shown.length} Personen; {visible.length - shown.length} fehlen.
          </p>
        )}
        {empty ? <p role="status">Im Ausschnitt bleibt niemand übrig.</p> : (
          <p role="status"><strong>{describeSheets(plan, paper, size)}</strong></p>
        )}
        {!empty && size === 'fit' && plan.scale < readableScale && <p className="field-warning">Die Schrift wird sehr klein.</p>}
        {!empty && plan.sheets.length >= manySheets && (
          <p className="field-warning">
            Das sind viele Blätter. Verkleinern Sie den Ausschnitt im Stammbaum{desktop && ' oder wählen Sie ein großes Blatt'}.
          </p>
        )}
        <div className="actions">
          <button type="button" className="primary" disabled={busy || empty || size === 'large'} onClick={print}>Drucken</button>
          {desktop && (
            <button type="button" disabled={busy || empty} onClick={savePdf}>Als PDF speichern</button>
          )}
        </div>
        <p className="hint">
          {!desktop && 'Wählen Sie im Druckdialog dasselbe Papier und 100 %. Dort können Sie auch als PDF speichern. '}
          Das PDF ist nicht verschlüsselt.
        </p>
      </section>
      {!empty && (
        <PrintSheets layout={layout} plan={plan} title={title} date={new Date().toLocaleDateString('de-DE')}
          people={printed.length} />
      )}
    </div>
  )
}
