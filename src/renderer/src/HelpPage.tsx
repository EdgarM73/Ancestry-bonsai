import type { ReactNode } from 'react'
import type { Place } from './runtime'

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="card help-topic">
      <summary>{title}</summary>
      {children}
    </details>
  )
}

const storageNotes: Record<Place, string> = {
  browser: 'Alle Angaben liegen nur in diesem Browser und werden nicht übertragen. Sie gehen verloren, wenn dessen '
    + 'Websitedaten gelöscht werden. Bewahren Sie Ihre GEDCOM-Datei deshalb auf.',
  desktop: 'Alle Angaben liegen nur auf diesem Computer und werden nicht übertragen, solange Sie keinen Geräteabgleich '
    + 'einrichten. Dieser legt sie verschlüsselt in den Ordner, den Sie wählen.',
  server: 'Alle Angaben liegen auf dem Server, auf dem diese Anwendung läuft. Wer sich hier anmelden darf, sieht und '
    + 'ändert den ganzen Stammbaum, auch private Personen.'
}

/** Nicht alles gibt es überall; die Hilfe nennt nur, was hier vorhanden ist. */
export function HelpPage({ place }: { place: Place }) {
  const inBrowser = place === 'browser'
  return (
    <div className="help-page">
      <h2>Hilfe</h2>
      <Topic title="Erste Schritte">
        <ol>
          <li>Unter „Personen“ mit „Person anlegen“ beginnen. Ein Vor- oder Nachname genügt.</li>
          <li>Auf der Seite der Person Eltern, Partner und Kinder hinzufügen. Dabei lässt sich eine vorhandene
            Person auswählen oder eine neue anlegen.</li>
          <li>Unter „Stammbaum“ das Ergebnis ansehen.</li>
        </ol>
        <p>Haben Sie schon einen Stammbaum in einem anderen Programm, exportieren Sie ihn dort als GEDCOM-Datei und
          öffnen Sie diese unter „{inBrowser ? 'Import' : 'Import und Export'}“.</p>
      </Topic>
      <Topic title="Unsichere Angaben">
        <p>Ein Datum dürfen Sie frei eintragen, zum Beispiel „um 1900“. Ist ein Ort eingetragen, lässt er sich unter
          „Genauigkeit“ als ungefähr oder unsicher kennzeichnen; beim Geburtsort steht das Feld unter „Weitere
          Angaben“.{inBrowser ? '' : ' Andere Programme übernehmen diese Kennzeichnung aus einer GEDCOM-Datei meist nicht.'}</p>
      </Topic>
      <Topic title="Personen finden">
        <p>Die Suche oben findet Namen, Geburtsorte und Geburtsdaten. In der Personenliste grenzen Filter wie
          Nachname, Geburtsjahr oder Geburtsort die Anzeige ein. „Vorfahren auflisten“ und „Nachkommen auflisten“
          auf der Seite einer Person zeigen nur deren Zweig.</p>
      </Topic>
      {!inBrowser && (
        <Topic title="Doppelte Personen zusammenführen">
          <p>Öffnen Sie eine der beiden Personen und drücken Sie „Zusammenführen“. Nach der Auswahl des zweiten Eintrags
            stehen beide nebeneinander; wo sie sich widersprechen, wählen Sie die richtige Angabe. Beziehungen, Ereignisse,
            Belege und Medien beider bleiben erhalten.</p>
          <p>Unter „Entfernte Personen“ lassen sich beide auch später „Wieder trennen“.</p>
        </Topic>
      )}
      <Topic title="Beziehungen ändern">
        <p>Mit „Beziehung bearbeiten“ ändern Sie Art, Status, Heirat und Scheidung. Bei einer Eltern-Kind-Beziehung
          lassen sich beide Personen tauschen. Soll aus einer Partnerschaft eine andere Beziehung werden, müssen
          Angaben wie Heirat, Belege oder Medien vorher entfernt werden, damit nichts unbemerkt verloren geht.</p>
      </Topic>
      <Topic title="Stammbaum bedienen">
        <ul>
          <li>Ein Klick wählt eine Person aus, ein Doppelklick öffnet ihre Seite.</li>
          <li>Verschieben: ziehen, scrollen oder Pfeiltasten.</li>
          <li>Zoomen: Schaltflächen, Strg + Mausrad oder die Tasten + und −. Die Taste 0 zeigt den ganzen Baum.</li>
          <li>„Ansicht“ zeigt alle, die nahe Familie, Ahnen oder Nachkommen der ausgewählten Person.</li>
        </ul>
        <p>Bei mehr als 500 Personen erscheint ein Ausschnitt rund um die ausgewählte Person.</p>
      </Topic>
      <Topic title="Gelöschtes zurückholen">
        <p>Direkt nach dem Löschen hilft „Rückgängig“. Später finden Sie Personen, Quellen{inBrowser ? '' : ', Medien'} und
          Belege auf der jeweiligen Seite über „Entfernte Personen“ oder „Gelöschte …“. Gelöschte
          Beziehungen lassen sich nicht zurückholen.</p>
      </Topic>
      {!inBrowser && (
        <>
          <Topic title="GEDCOM weitergeben">
            <p>Unter „Import und Export“ wählen Sie den Umfang und was mit privaten Personen geschieht. Ein
              Familienzweig enthält entweder die Vorfahren einer Person oder ihre Nachkommen mit deren Partnern. Kann etwas nicht mitgegeben werden, zeigt die App vorher eine Liste. Die Datei ist
              nicht verschlüsselt.</p>
          </Topic>
          {place === 'desktop' && <Topic title="Auf mehreren Computern arbeiten">
            <p>Unter „Einstellungen → Geräteabgleich“ verbinden Sie eigene Computer über einen gemeinsamen Ordner, etwa in
              OneDrive oder Google Drive. Beginnen Sie auf dem Gerät, dessen Stammbaum gelten soll. Auf jedem weiteren wählen Sie
              denselben Ordner und geben das Kennwort ein; ein dort vorhandener Stammbaum wird gesichert und ersetzt.</p>
            <p>Ihre eigenen Änderungen legt die App beim Start, kurz nach dem Speichern und beim Beenden im Ordner ab. Jede
              Minute sucht sie nach Änderungen anderer Geräte und fragt, ob sie diese übernehmen soll. Haben zwei Geräte
              dieselbe Angabe verschieden geändert, entscheiden Sie. GEDCOM-Dateien importieren Sie am besten nur auf
              einem Gerät, sonst können Personen doppelt erscheinen.</p>
            <p>Alte Dateien im Ordner räumt die App auf, sobald alle Geräte sie übernommen haben. Entfernen Sie Geräte, die
              Sie nicht mehr benutzen, unter „Einstellungen → Geräteabgleich“ aus der Liste.</p>
            <p>Statt eines Ordners geht auch ein eigener Server mit der Docker-Version. Den Verbindungscode dafür legen Sie im
              Browser auf dem Server an, unter „Einstellungen → Desktop-Apps verbinden“.</p>
          </Topic>}
          {place === 'server' && <Topic title="Gemeinsam arbeiten">
            <p>Mehrere Personen können den Stammbaum gleichzeitig benutzen. Fremde Änderungen erscheinen nach spätestens
              einer Minute, aber nicht, solange ein Formular offen ist. Hat inzwischen jemand anderes etwas geändert, weist
              Sie die App beim Speichern darauf hin; ein zweiter Versuch übernimmt, was Sie geändert haben.</p>
            <p>Unter „Einstellungen → Geräteabgleich“ gleicht der Server denselben Stammbaum mit Desktop-Apps ab. Legen Sie
              dafür unter „Desktop-Apps verbinden“ je Gerät einen Verbindungscode an.</p>
          </Topic>}
          <Topic title="Daten sichern">
            <p>Erstellen Sie unter „Sicherung“ regelmäßig eine Sicherung und bewahren Sie sie an einem anderen Ort auf,
              etwa auf einem USB-Stick. Bilddateien sind darin nicht enthalten und müssen eigens gesichert werden. Das
              Wiederherstellen ersetzt den ganzen Bestand.</p>
          </Topic>
        </>
      )}
      {place === 'desktop' && (
        <Topic title="Datenordner ändern">
          <p>Unter „Einstellungen“ zieht der Stammbaum in einen anderen Ordner um; der bisherige Stand bleibt als Kopie
            am alten Ort. Liegt im neuen Ordner schon ein Stammbaum, können Sie ihn öffnen. Bei der portablen Version
            liegen die Daten immer neben der Programmdatei.</p>
        </Topic>
      )}
      <Topic title="Datenschutz">
        <p>{storageNotes[place]}
          {' '}Kennzeichnen Sie lebende Personen als privat. Unter „Einstellungen“ lassen sich private Personen
          ausblenden.</p>
      </Topic>
    </div>
  )
}
