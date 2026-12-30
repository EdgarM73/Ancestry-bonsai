import { useEffect, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import { formatLifeDates } from '../../shared/life-event'
import { factLabels } from '../../shared/person-match'
import { displayName } from '../../shared/person-name'
import type { MatchPartner, Person } from '../../shared/types'

const maxContactLength = 300
const levelLabels = { likely: 'wahrscheinlich dieselbe Person', possible: 'möglicherweise dieselbe Person' }

interface PartnerCardProps {
  partner: MatchPartner
  people: Person[]
  busy: boolean
  onOpenPerson: (personId: string) => void
  /** Ohne „contact“ wird die Zustimmung zurückgezogen. */
  onContact: (partner: MatchPartner, contact?: string) => void
}

/** Eigene Komponente, damit sie sich ohne Austauschserver darstellen und prüfen lässt. */
export function PartnerCard({ partner, people, busy, onOpenPerson, onContact }: PartnerCardProps) {
  const [contact, setContact] = useState('')
  const { number, allowed, contact: theirs, matches } = partner
  return (
    <section className="card" aria-labelledby={`partner-${number}`}>
      <h3 id={`partner-${number}`}>Anderer Stammbaum {number}</h3>
      {matches.length === 0 ? <p>Derzeit keine gemeinsamen Personen.</p> : (
        <ul className="sync-devices">
          {matches.map(({ id, personId, level, facts, foundAt }) => {
            const person = people.find((entry) => entry.id === personId)
            return (
              <li key={id}>
                <span>
                  {person ? <button type="button" className="link-button" onClick={() => onOpenPerson(personId)}>
                    {displayName(person)}</button> : 'Eine Person, die hier nicht mehr angezeigt wird'}
                  {person && ` ${formatLifeDates(person)}`}: <strong>{levelLabels[level]}</strong>
                  <br />
                  <span className="hint">Gleich sind: {facts.map((fact) => factLabels[fact]).join(', ')}. Gefunden
                    am {new Date(`${foundAt}T12:00:00`).toLocaleDateString('de-DE', { dateStyle: 'medium' })}.</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {theirs !== undefined ? <p>Kontaktangaben des anderen: <strong>{theirs}</strong></p>
        : allowed ? <p>Sie haben dem Kontakt zugestimmt. Sobald der andere ebenfalls zustimmt, sehen Sie beide die Angaben.</p>
        : <p>Wer dahintersteht, erfahren Sie erst, wenn beide dem Kontakt zustimmen.</p>}
      {allowed ? (
        <button type="button" disabled={busy} onClick={() => onContact(partner)}>Zustimmung zurückziehen</button>
      ) : (
        <>
          <div className="form-grid">
            <label>
              Ihre Kontaktangaben für diesen Stammbaum
              <input value={contact} maxLength={maxContactLength} placeholder="Name und E-Mail-Adresse"
                onChange={(event) => setContact(event.target.value)} />
            </label>
          </div>
          <p className="hint">Der andere sieht sie, sobald auch er zustimmt. Der Betreiber des Austauschservers kann sie lesen.</p>
          <button type="button" disabled={busy || !contact.trim()} onClick={() => onContact(partner, contact)}>
            Kontakt erlauben</button>
        </>
      )}
    </section>
  )
}

interface MatchesPageProps {
  people: Person[]
  onOpenPerson: (personId: string) => void
  /** Angesehene Treffer gelten nicht mehr als neu. */
  onSeen: () => Promise<void>
  onStatus: (status: string) => void
}

export function MatchesPage({ people, onOpenPerson, onSeen, onStatus }: MatchesPageProps) {
  const [partners, setPartners] = useState<MatchPartner[] | null>(null)
  const [weak, setWeak] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  const load = (withWeak: boolean): Promise<void> => run(async () => {
    setPartners(await window.api.listMatches(withWeak))
    setWeak(withWeak)
    await onSeen()
  })
  useEffect(() => void load(false), [])

  const changeContact = ({ code }: MatchPartner, contact?: string): Promise<void> => run(async () => {
    await window.api.setMatchContact(code, contact)
    setPartners(await window.api.listMatches(weak))
    onStatus(contact === undefined ? 'Zustimmung zurückgezogen' : 'Kontakt erlaubt')
  })

  return (
    <div className="conflicts-page">
      <h2>Treffer aus dem Personenabgleich</h2>
      <p className="hint">Ein Treffer ist nur ein Hinweis. Ob es wirklich dieselbe Person ist, zeigt erst der Austausch mit dem
        anderen Teilnehmer.</p>
      <label className="checkbox-label">
        <input type="checkbox" checked={weak} disabled={busy} onChange={(event) => load(event.target.checked)} />
        Auch schwächere Treffer zeigen
      </label>
      {busy && <p role="status">Bitte warten …</p>}
      {error && <p role="alert" className="field-error">{error}</p>}
      {partners?.length === 0 && <p>Bisher gibt es keine Treffer.</p>}
      {partners?.map((partner) => (
        <PartnerCard key={partner.code} partner={partner} people={people} busy={busy} onOpenPerson={onOpenPerson}
          onContact={changeContact} />
      ))}
    </div>
  )
}
