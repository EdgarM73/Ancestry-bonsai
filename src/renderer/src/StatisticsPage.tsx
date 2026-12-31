import { useMemo, type ReactNode } from 'react'
import type { PersonFilter } from '../../shared/person-filter'
import { buildStatistics, smallestSample, type Average, type Count, type Ranking } from '../../shared/statistics'
import type { Person, Relationship, SourceRecords } from '../../shared/types'

interface StatisticsPageProps {
  people: Person[]
  relationships: Relationship[]
  records: SourceRecords
  /** Öffnet die Personenliste mit diesem Filter. */
  onShowPeople: (filter: Partial<PersonFilter>) => void
}

const number = (value: number): string => value.toLocaleString('de-DE')

export function StatisticsPage({ people, relationships, records, onShowPeople }: StatisticsPageProps) {
  const result = useMemo(() => buildStatistics(people, relationships, records), [people, relationships, records])

  function renderBars(title: string, basis: string, counts: Count[]): ReactNode {
    const largest = Math.max(1, ...counts.map(({ count }) => count))
    return (
      <div>
        <h4>{title}</h4>
        <p className="hint">{basis}</p>
        {counts.length > 0 && (
          <ul className="bars" aria-label={title}>
            {counts.map(({ label, count, filter }) => (
              <li key={label}>
                <span className="bar-label">
                  {filter ? <button type="button" className="name-button" onClick={() => onShowPeople(filter)}>{label}</button> : label}
                </span>
                <span className="bar" aria-hidden="true">
                  {count > 0 && <span style={{ width: `${(count / largest) * 100}%` }} />}
                </span>
                <span className="bar-count">{number(count)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  }

  const renderRanking = (title: string, { top, different, known }: Ranking): ReactNode => renderBars(title,
    `${different > top.length ? `Die häufigsten ${top.length} von ${number(different)} verschiedenen, a` : 'A'}ngegeben bei ${
      number(known)} von ${number(result.people)} Personen`, top)

  function renderAges(title: string, total: Average, basis: string, centuries: Array<Average & { label: string }>): ReactNode {
    return (
      <div>
        <h4>{title}</h4>
        <p>{total.mean === undefined ? `Kein Mittelwert, berechenbar nur bei ${basis}.` : `${total.mean} Jahre, aus ${basis}`}</p>
        {total.mean !== undefined && centuries.length > 1 && (
          <table className="ages">
            <thead><tr><th scope="col">Geboren im</th><th scope="col">Alter</th><th scope="col">Grundlage</th></tr></thead>
            <tbody>
              {centuries.map(({ label, mean, count }) => (
                <tr key={label}><td>{label}</td><td>{mean === undefined ? '–' : `${mean} Jahre`}</td><td>{number(count)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    )
  }

  const totals: Array<[string, number]> = [
    ['Personen', result.people], ['Partnerschaften', result.partnerships], ['Generationen', result.generations],
    ['Quellen', result.sources], ['Personen ohne Beleg', result.uncited]
  ]
  return (
    <section className="statistics-page" aria-labelledby="statistics-title">
      <h2 id="statistics-title">Statistik</h2>
      {result.people === 0 ? <p>Noch keine Personen vorhanden.</p> : (
        <>
          <section className="card" aria-labelledby="totals-title">
            <h3 id="totals-title">Bestand</h3>
            <dl>{totals.map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{number(count)}</dd></div>)}</dl>
            <p className="hint">Generationen: Personen in der längsten Linie von einem Vorfahren zu einem Nachkommen.</p>
          </section>
          <section className="card" aria-labelledby="decades-title">
            <h3 id="decades-title">Zeit</h3>
            {result.mixedEras && <p className="hint">Dieser Stammbaum enthält Jahre verschiedener Zeitrechnungen. Sie stehen hier in denselben Jahrzehnten.</p>}
            <div className="statistics-columns">
              {renderBars('Geburten je Jahrzehnt', `Jahr bekannt bei ${number(result.birthsKnown)} von ${number(result.people)} Personen`, result.births)}
              {renderBars('Todesfälle je Jahrzehnt', `Jahr bekannt bei ${number(result.deathsKnown)} von ${number(result.deceased)} Verstorbenen`, result.deaths)}
            </div>
          </section>
          <section className="card" aria-labelledby="ages-title">
            <h3 id="ages-title">Mittleres Alter</h3>
            <div className="statistics-columns">
              {renderAges('Beim Tod', result.deathAge, `${number(result.deathAge.count)} von ${number(result.deceased)} Verstorbenen`, result.deathAges)}
              {renderAges('Bei der Heirat', result.marriageAge, `${number(result.marriageAge.count)} von ${number(result.spouses)} Eheleuten`, result.marriageAges)}
            </div>
            <p className="hint">Einen Mittelwert gibt es erst ab {smallestSample} Personen. Wer mehrmals geheiratet hat, zählt bei jeder Heirat.</p>
          </section>
          <section className="card" aria-labelledby="ranking-title">
            <h3 id="ranking-title">Häufig</h3>
            <div className="statistics-columns">
              {renderRanking('Nachnamen', result.lastNames)}
              {renderRanking('Vornamen', result.firstNames)}
              {renderRanking('Geburtsorte', result.birthPlaces)}
            </div>
          </section>
        </>
      )}
    </section>
  )
}
