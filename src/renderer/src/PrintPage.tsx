import { useCallback, useContext, useMemo, useState } from 'react'
import { buildFan } from '../../shared/fan-chart'
import { displayName } from '../../shared/person-name'
import { fitOnePage, manySheets, planPrint, readableScale, suggestSize, type Box, type Paper, type PrintPlan, type PrintSize } from '../../shared/print-layout'
import { countGroups, printablePortraits, protectPeople, type PrivatePeople } from '../../shared/private-people'
import type { AppSettings, Person, Relationship } from '../../shared/types'
import { FanDrawing } from './FanChart'
import { MediaContext } from './media-context'
import { PortraitSwitch } from './PortraitSwitch'
import { PrivatePeopleField, PrivatePeopleWarnings, usePrinting, type DesktopPrinter } from './printing'
import { PrintSheets, SheetTree, treeContent, treeSize } from './PrintSheets'
import { cardWidth, findCenter, layoutFamilyTree, limitPeople, portraitCardWidth, selectVisible, type TreeState } from './tree-layout'
import { usePortraits, usePortraitSwitch } from './usePortraits'
import { toMillimetres, usePageSize } from './usePageSize'

interface PrintPageProps {
  people: Person[]
  relationships: Relationship[]
  /** Ansicht des Baums; gedruckt wird derselbe Ausschnitt. */
  tree: TreeState
  selectedPersonId: string | null
  settings: AppSettings
  /** Bilder, die eine private Person zeigen können; aus dem ungefilterten Bestand. */
  privateMedia: ReadonlySet<string>
  /** Nur Desktop; sonst druckt der Browser. */
  desktop?: DesktopPrinter
  onStatus: (status: string) => void
}

const modeNames: Record<TreeState['mode'], string> = {
  all: 'Gesamter Stammbaum', near: 'Nahe Familie', ancestors: 'Ahnen', descendants: 'Nachkommen', fan: 'Ahnen'
}
const treeLegend = 'Durchgezogen: Eltern und Kinder · gestrichelt: Partnerschaft · gepunktet: Adoptiv- oder Pflegebeziehung'
const fanLegend = 'Väter links, Mütter rechts · leeres Feld: keine Angabe · gepunkteter Bogen: Adoptiv- oder Pflegebeziehung'
/** Ein kleiner Fächer darf das Blatt füllen. */
const largestFan = 3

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

export function WithheldPortraits({ count }: { count: number }) {
  if (count === 0) return null
  const missing = count === 1 ? '1 Porträt fehlt' : `${count} Porträts fehlen`
  return <p className="hint">{missing} im Ausdruck, weil das Bild eine private Person zeigen kann.</p>
}

export function PrintPage({ people, relationships, tree, selectedPersonId, settings, privateMedia, desktop, onStatus }: PrintPageProps) {
  const [paper, setPaper] = useState<Paper>('A4')
  /** Ohne eigene Wahl der Vorschlag der App. */
  const [chosenSize, setChosenSize] = useState<PrintSize | null>(null)
  const [ownTitle, setOwnTitle] = useState<string | null>(null)
  const [privatePeople, setPrivatePeople] = useState<PrivatePeople>(settings.exportPrivatePeople)
  const { busy, print, savePdf } = usePrinting(desktop, onStatus)

  const center = findCenter(people, tree, selectedPersonId)
  const visible = useMemo(() => {
    if (!center) return selectVisible(people, relationships, tree, selectedPersonId)
    const shown = new Set(buildFan(center.id, people, relationships, tree.steps).cells.map(({ personId }) => personId))
    return people.filter(({ id }) => shown.has(id))
  }, [people, relationships, tree, selectedPersonId, center])
  const shown = useMemo(() => limitPeople(visible, relationships, selectedPersonId), [visible, relationships, selectedPersonId])
  const privateCount = shown.filter((person) => person.private).length
  const { printed, fan, linked, splits } = useMemo(() => {
    const kept = protectPeople(shown, privatePeople)
    // Der Fächer zählt mit allen Personen, damit niemand in ein falsches Feld rückt.
    const fan = center && buildFan(center.id, people, relationships, tree.steps,
      new Set(privatePeople === 'exclude' ? shown.filter((person) => person.private).map(({ id }) => id) : []))
    const drawn = new Set(fan?.cells.map(({ personId }) => personId))
    const printed = fan ? kept.filter(({ id }) => drawn.has(id)) : kept
    const ids = new Set(printed.map(({ id }) => id))
    return {
      printed, fan,
      linked: relationships.filter(({ fromPersonId, toPersonId }) => ids.has(fromPersonId) && ids.has(toPersonId)),
      splits: !fan && countGroups(printed, relationships) > countGroups(shown, relationships, (person) => !person.private)
    }
  }, [shown, relationships, privatePeople, center, people, tree.steps])

  const [showPortraits, setShowPortraits] = usePortraitSwitch()
  const loaded = usePortraits(fan ? [] : printed.map(({ id }) => id), useContext(MediaContext)?.records)
  const allowed = useMemo(() => printablePortraits(loaded.portraits,
    shown.filter(({ id }) => printed.some((person) => person.id === id)), privatePeople, privateMedia),
    [loaded.portraits, shown, printed, privatePeople, privateMedia])
  const portraits = showPortraits && allowed.size > 0 ? allowed : undefined
  // Auch ohne private Person im Ausschnitt kann ein Bild eine zeigen; das soll nicht stumm fehlen.
  const withheld = showPortraits
    ? printed.filter(({ id, private: hidden }) => !hidden && loaded.portraits.has(id) && !allowed.has(id)).length : 0
  const width = portraits ? portraitCardWidth : cardWidth
  const { layout, content, measured } = useMemo(() => {
    const layout = layoutFamilyTree(fan ? [] : printed, linked, width)
    const content = treeContent(layout)
    return { layout, content, measured: fan ?? treeSize(layout, content) }
  }, [fan, printed, linked, width])
  const size = fan ? 'fit' : chosenSize ?? suggestSize(measured, paper)
  const plan = useMemo(() => fan ? fitOnePage({ width: fan.width, height: fan.height }, paper, largestFan)
    : planPrint(measured, content, paper, size), [fan, measured, content, paper, size])
  const draw = useCallback((part: Box) => fan
    ? <FanDrawing fan={fan} people={new Map(printed.map((person) => [person.id, person]))} />
    : <SheetTree layout={layout} part={part} portraits={portraits} />, [fan, layout, printed, portraits])

  const selected = tree.mode === 'all' ? undefined : center ?? people.find(({ id }) => id === selectedPersonId)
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
          {!fan && <label>
            Größe
            <select value={size} onChange={(event) => setChosenSize(event.target.value as PrintSize)}>
              <option value="fit">Auf ein Blatt</option>
              <option value="tiles">Gut lesbar, mehrere Blätter</option>
              {desktop && <option value="large">Ein großes Blatt (PDF)</option>}
            </select>
          </label>}
          {privateCount > 0 && (
            <PrivatePeopleField count={privateCount} value={privatePeople} onChange={choosePrivatePeople} />
          )}
        </div>
        <PrivatePeopleWarnings count={privateCount} value={privatePeople} namesPrivate={namesPrivate} />
        {fan && privatePeople === 'exclude' && privateCount > 0 && (
          <p className="field-warning">Private Personen und ihre Ahnen bleiben als leere Felder stehen.</p>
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
        {!fan && allowed.size > 0 && <PortraitSwitch checked={showPortraits} onChange={setShowPortraits} />}
        <WithheldPortraits count={withheld} />
        {!loaded.ready && <p className="hint" role="status">Porträts werden geladen …</p>}
        {loaded.problem && <p className="field-warning">Porträts konnten nicht geladen werden: {loaded.problem}</p>}
        <div className="actions">
          <button type="button" className="primary" disabled={busy || empty || size === 'large' || !loaded.ready}
            onClick={() => print(paper, plan.landscape)}>Drucken</button>
          {desktop && (
            <button type="button" disabled={busy || empty || !loaded.ready} onClick={() => savePdf('tree')}>Als PDF speichern</button>
          )}
        </div>
        <p className="hint">
          {!desktop && 'Wählen Sie im Druckdialog dasselbe Papier und 100 %. Dort können Sie auch als PDF speichern. '}
          Das PDF ist nicht verschlüsselt.
        </p>
      </section>
      {!empty && (
        <PrintSheets draw={draw} legend={fan ? fanLegend : treeLegend} plan={plan} title={title} date={new Date().toLocaleDateString('de-DE')}
          people={printed.length} />
      )}
    </div>
  )
}
