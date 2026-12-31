import { version } from '../../../package.json'
import { pageSizes } from '../../shared/settings'
import type { AiAccessStatus, AppSettings, MatchStatus, SyncStatus } from '../../shared/types'
import type { Place } from './runtime'
import { useEditing } from './permissions'
import {
  describeSection, sectionTitle, shownGroups, type SectionGroup, type SectionSources, type SettingsSection
} from './settings-sections'
import { useSectionSources } from './useSectionSources'

interface SectionRowsProps {
  groups: SectionGroup[]
  place: Place
  sources: SectionSources
  onOpen: (section: SettingsSection) => void
}

/** Eigene Komponente, damit sich die Zeilen ohne Abfragen darstellen und prüfen lassen. */
export function SectionRows({ groups, place, sources, onOpen }: SectionRowsProps) {
  return shownGroups(groups, place, sources).map(({ title, sections }) => (
    <section key={title} className="settings-group" aria-label={title}>
      <h3>{title}</h3>
      <ul className="settings-rows">
        {sections.map((section) => {
          const state = describeSection(section, place, sources)
          return (
            <li key={section}>
              <button type="button" onClick={() => onOpen(section)}>
                <span className="row-title">{sectionTitle(section, place)}</span>{' '}
                <span className={state?.urgent ? 'row-state field-error' : 'row-state hint'}>{state?.text}</span>
                <span className="row-arrow" aria-hidden="true">›</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  ))
}

interface SettingsPageProps extends Pick<SectionSources, 'settings' | 'sync' | 'match' | 'ai'> {
  place: Place
  /** Die Bereiche mit eigener Seite, die es hier gibt. */
  groups: SectionGroup[]
  onChange: (settings: AppSettings) => void
  onOpen: (section: SettingsSection) => void
}

/** Die Übersicht: häufige Einstellungen direkt, alles andere als Zeile mit Zustand und eigener Seite. */
export function SettingsPage({ settings, place, groups, sync, match, ai, onChange, onOpen }: SettingsPageProps) {
  const editing = useEditing()
  const fetched = useSectionSources(groups.flatMap(({ sections }) => sections), place)
  const change = (changes: Partial<AppSettings>): void => onChange({ ...settings, ...changes })

  return (
    <div className="settings-page">
      <h2>Einstellungen</h2>
      <p className="hint">Änderungen gelten sofort.</p>
      <section className="card" aria-labelledby="view-settings-title">
        <h3 id="view-settings-title">Darstellung</h3>
        <div className="form-grid">
          <label>
            Stammbaum beim Start
            <select value={settings.treeMode}
              onChange={(event) => change({ treeMode: event.target.value as AppSettings['treeMode'] })}>
              <option value="all">Gesamt</option>
              <option value="near">Nahe Familie</option>
              <option value="ancestors">Ahnen</option>
              <option value="descendants">Nachkommen</option>
              <option value="fan">Fächer</option>
            </select>
          </label>
          <label>
            Personen je Seite
            <select value={settings.pageSize} onChange={(event) => change({ pageSize: Number(event.target.value) })}>
              {pageSizes.map((size) => <option key={size}>{size}</option>)}
            </select>
          </label>
        </div>
      </section>
      {editing && <section className="card" aria-labelledby="privacy-settings-title">
        <h3 id="privacy-settings-title">Datenschutz</h3>
        <label className="checkbox-label">
          <input type="checkbox" checked={settings.hidePrivate}
            onChange={(event) => change({ hidePrivate: event.target.checked })} />
          Private Personen in der App ausblenden
        </label>
        <p className="hint">
          Das ist nützlich, wenn andere mit auf den Bildschirm sehen. Die Angaben bleiben gespeichert und sind
          nicht verschlüsselt; Sicherungen enthalten sie weiterhin.
        </p>
      </section>}
      <SectionRows groups={groups} place={place} sources={{ settings, sync, match, ai, ...fetched }} onOpen={onOpen} />
      <p className="hint">Ancestry Bonsai {version} · Sprache: Deutsch</p>
    </div>
  )
}
