import { useContext, type ReactNode } from 'react'
import { inAndroidApp, type Place } from './runtime'
import { UploadContext, useEditing } from './permissions'
import { sectionTitle, type SettingsSection } from './settings-sections'

/** Aufgeklappte Themen bleiben offen, damit „Zurück“ nach einem Link wieder an dieselbe Stelle führt. */
const openTopics = new Set<string>()

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="card help-topic" open={openTopics.has(title)} onToggle={({ currentTarget }) => {
      if (currentTarget.open) openTopics.add(title)
      else openTopics.delete(title)
    }}>
      <summary>{title}</summary>
      {children}
    </details>
  )
}

const appNote = 'Alle Angaben liegen in dieser App auf Ihrem Handy. Sie werden nicht übertragen, solange Sie den Geräteabgleich nicht '
  + 'einrichten; danach gehen sie verschlüsselt an Ihren Server und die anderen Geräte. Wer die App oder ihre '
  + 'Daten löscht, löscht auch den Stammbaum auf dem Handy. Erstellen Sie deshalb regelmäßig eine Sicherung an einem anderen Ort.'

const storageNotes: Record<Place, string> = {
  browser: 'Alle Angaben liegen nur in diesem Browser und werden nicht übertragen. Sie gehen verloren, wenn dessen '
    + 'Websitedaten gelöscht werden. Erstellen Sie deshalb regelmäßig eine Sicherung.',
  desktop: 'Alle Angaben liegen nur auf diesem Computer und werden nicht übertragen, solange Sie weder den Geräteabgleich '
    + 'noch den Personenabgleich oder den KI-Zugang einrichten. Was dabei den Computer verlässt, steht dort in den Einstellungen.',
  server: 'Alle Angaben liegen auf dem Server, auf dem diese Anwendung läuft. Wer ihn bearbeiten darf, sieht und '
    + 'ändert den ganzen Stammbaum, auch private Personen. Wer nur ansehen darf, sieht keine privaten Personen.'
}

interface HelpPageProps {
  place: Place
  canManage?: boolean
  /** Bereiche der Einstellungen, die es hier gibt; nur zu ihnen führen Links. */
  sections: SettingsSection[]
  /** Ohne Bereich die Übersicht. */
  onOpenSettings: (section?: SettingsSection) => void
}

/** Nicht alles gibt es überall; die Hilfe nennt nur, was hier vorhanden ist. */
export function HelpPage({ place, canManage = true, sections, onOpenSettings }: HelpPageProps) {
  const editing = useEditing()
  const mayUpload = useContext(UploadContext)
  const link = (label: string, section?: SettingsSection): ReactNode => (
    <button type="button" className="link-button in-text" onClick={() => onOpenSettings(section)}>{label}</button>
  )
  /** Nur für Bereiche auf diesem Gerät; Wege auf einem anderen bleiben Text. */
  const path = (section: SettingsSection, before = 'Einstellungen → '): ReactNode => {
    const label = before + sectionTitle(section, place)
    return sections.includes(section) ? link(label, section) : `„${label}“`
  }
  return (
    <div className="help-page">
      <h2>Hilfe</h2>
      {editing && <Topic title="Erste Schritte">
        <ol>
          <li>Unter „Personen“ mit „Person anlegen“ beginnen. Ein Vor- oder Nachname genügt.</li>
          <li>Auf der Seite der Person Eltern, Partner und Kinder hinzufügen. Dabei lässt sich eine vorhandene
            Person suchen oder eine neue anlegen.</li>
          <li>Unter „Stammbaum“ das Ergebnis ansehen.</li>
        </ol>
        {canManage && <p>Haben Sie schon einen Stammbaum in einem anderen Programm, exportieren Sie ihn dort als GEDCOM-Datei
          und öffnen Sie diese unter „Import und Export“.</p>}
      </Topic>}
      {editing && <Topic title="Unsichere Angaben">
        <p>Ein Datum dürfen Sie frei eintragen, zum Beispiel „um 1900“. Ist ein Ort eingetragen, lässt er sich unter
          „Genauigkeit“ als ungefähr oder unsicher kennzeichnen; beim Geburtsort steht das Feld unter „Weitere
          Angaben“. Andere Programme übernehmen diese Kennzeichnung aus einer GEDCOM-Datei meist nicht.</p>
      </Topic>}
      <Topic title="Personen finden">
        <p>Die Suche oben findet Namen, Geburtsorte und Geburtsdaten. Unter „Ähnlich geschrieben“ stehen Namen, die gleich
          klingen oder sich nur in ein, zwei Buchstaben unterscheiden, etwa Meyer bei „Maier“. In der Personenliste grenzen Filter wie
          Nachname, Geburtsjahr oder Geburtsort die Anzeige ein. „Vorfahren auflisten“ und „Nachkommen auflisten“
          auf der Seite einer Person zeigen nur deren Zweig.</p>
        <p>„Weitere Filter“ findet auch, wer in einem Jahr lebte, je an einem Ort war, einen Beruf hatte oder wem Eltern, Belege
          oder Bilder fehlen. „Vielleicht“ heißt, dass Angaben zum Leben fehlen oder ungenau sind.
          „Filter speichern“ merkt sich eine Einstellung{place === 'server' && ', außer beim gemeinsamen Lesezugang'}.</p>
      </Topic>
      <Topic title="Orte">
        <p>„Orte“ über der Personenliste zeigt alle eingetragenen Orte und was dort geschah. „Ähnliche Schreibweise“ weist auf Orte
          hin, die dasselbe meinen könnten. Die Suche findet Orte auch unter früheren Namen und über den übergeordneten Ort.</p>
        <p>„Ansicht“ zeigt die Orte auch als Karte. Sie läuft ohne Netz und überträgt nichts. Ein Punkt ist umso größer, je mehr dort
          geschah, und nennt beim Anklicken Orte und Personen. Zoomen geht mit den Knöpfen, mit Strg und Mausrad oder mit zwei Fingern.</p>
        <p>„In OpenStreetMap öffnen“ auf der Seite eines Orts überträgt dessen Koordinaten an openstreetmap.org.</p>
        {editing && <p>Fehlen Koordinaten, sucht „In OpenStreetMap suchen“ dort nach dem Ortsnamen. Das gefundene Paar lässt sich
          unter „Angaben bearbeiten“ einfügen.</p>}
        {editing && <p>„Schreibweise ändern“ vereinheitlicht sie bei allen ausgewählten Einträgen auf einmal. Das lässt sich mit „Rückgängig“
          zurücknehmen, solange der Hinweis dazu sichtbar ist.</p>}
        {editing && <p>„Angaben bearbeiten“ hält übergeordneten Ort, frühere Namen, Koordinaten und Notizen fest. Kreis und Land
          lassen sich nacheinander eintragen: beim Dorf den Kreis, beim Kreis das Land.</p>}
      </Topic>
      <Topic title="Lebenslauf und Statistik">
        <p>Der „Lebenslauf“ auf der Seite einer Person ordnet ihre Ereignisse nach der Zeit. Was Angehörige betrifft, steht
          blasser dazwischen. Er erscheint ab drei Einträgen mit Jahr.</p>
        <p>„Statistik“ über der Personenliste zeigt den ganzen Stammbaum in Zahlen. Ein Klick auf einen Nachnamen, einen
          Geburtsort oder ein Jahrzehnt der Geburten öffnet die passende Personenliste.</p>
      </Topic>
      <Topic title="Paten, Zeugen und andere Beteiligte">
        {editing && <p>„Beteiligte hinzufügen“ steht bei jedem Ereignis, auch bei Geburt, Tod und Heirat. Wählen Sie eine Person aus dem Stammbaum
          oder tragen Sie nur einen Namen ein, dazu die Rolle.</p>}
        <p>Bei der beteiligten Person steht unter „Beteiligt an Ereignissen“, wo sie dabei war, zum Beispiel „1901 Pate bei der Taufe von Karl
          Beispiel“. Für die Verwandtschaft zählt das nicht.</p>
        {place === 'server' && editing && <p>Wer nur ansehen darf, sieht Beteiligte nur, wenn sie einen eigenen Eintrag haben und nicht privat sind.</p>}
      </Topic>
      {editing && <Topic title="Aufgaben">
        <p>Offene Fragen halten Sie mit „Aufgabe hinzufügen“ bei einer Person oder Partnerschaft fest. „Aufgaben“ über der
          Personenliste sammelt alle, auch solche ohne Person. Das Kästchen erledigt eine Aufgabe. Unter „Bestand prüfen“ macht
          „Als Aufgabe merken“ aus einem Hinweis eine Aufgabe.</p>
        <p>Wer nur ansehen darf, sieht keine Aufgaben; im Druck und im Export kommen sie nicht vor.</p>
      </Topic>}
      <Topic title="Quellen und Archive">
        <p>Bei jeder Quelle steht, in welchem Archiv sie liegt und unter welcher Signatur. „Archive“ auf der Seite „Quellen“ zeigt
          alle Archive; auf der Seite eines Archivs stehen Anschrift, Webadresse und alles, was Sie dort nachsehen können.</p>
        {editing && <p>Archiv und Signatur tragen Sie im Formular der Quelle ein. Löschen Sie ein Archiv, bleiben seine Quellen erhalten.</p>}
        {place === 'server' && editing && <p>Wer nur ansehen darf, sieht die Notizen zu Archiven nicht.</p>}
      </Topic>
      <Topic title="Verwandtschaft berechnen">
        <p>„Verwandtschaft berechnen“ oben auf der Seite einer Person sagt, wie sie mit einer zweiten verwandt ist, und zeigt den Weg
          über die gemeinsamen Vorfahren. Sind zwei Personen mehrfach verwandt, erscheinen bis zu fünf Wege. Ein Onkel
          2. Grades ist ein Cousin eines Elternteils.</p>
        <p>„Keine Verbindung erfasst“ heißt nur, dass der Stammbaum keine kennt.</p>
      </Topic>
      {editing && (
        <Topic title="Doppelte Personen zusammenführen">
          <p>Öffnen Sie eine der beiden Personen und drücken Sie „Zusammenführen“. Nach der Auswahl des zweiten Eintrags
            stehen beide nebeneinander; wo sie sich widersprechen, wählen Sie die richtige Angabe. Beziehungen, Ereignisse,
            Belege und Medien beider bleiben erhalten.</p>
          <p>Unter „Entfernte Personen“ lassen sich beide auch später „Wieder trennen“.</p>
        </Topic>
      )}
      {editing && <Topic title="Bilder und Urkunden">
        <p>„Medium hinzufügen“ steht bei Personen und Partnerschaften, bei Belegen, Quellen und an jedem Ereignis. Ein Klick
          auf ein Bild öffnet es groß. Mit „Person markieren“ ziehen Sie dort ein Rechteck um eine Person; mit der Tastatur
          verschieben die Pfeiltasten das Rechteck, mit Umschalt ändern sie seine Größe.</p>
        {mayUpload && <p>Mit „Bild auswählen“ laden Sie ein Bild hoch. Standort und Kameradaten werden vorher
          entfernt; übertragen wird erst beim „Speichern“.</p>}
        <p>„Als Porträt verwenden“ bei einem Bild auf der Seite einer Person wählt einen quadratischen Ausschnitt. Er steht
          beim Namen, auf der Karte im Stammbaum und im Ausdruck; „Porträts“ schaltet die Bilder dort ein und aus.</p>
        {place === 'desktop' && <p>Ist die App direkt mit Ihrem Server verbunden, holt sie dort Bilder, die auf diesem
          Computer fehlen. In die Sicherung der App kommen diese nicht; sie werden auf dem Server gesichert.</p>}
      </Topic>}
      {editing && <Topic title="Den Bestand prüfen">
        <p>„Bestand prüfen“ über der Personenliste sucht im ganzen Stammbaum nach Angaben, die nicht stimmen können oder fehlen,
          und nach Personen, die noch leben könnten und nicht als privat gekennzeichnet sind. Das Prüfen selbst ändert
          nichts. Was stimmt, blenden Sie mit „Ist in Ordnung“ aus.</p>
        <p>Mit „Mehrere als privat kennzeichnen“ wählen Sie dort vielleicht noch lebende Personen aus und kennzeichnen sie
          gemeinsam. „Rückgängig“ nimmt das direkt danach wieder zurück.</p>
      </Topic>}
      {editing && <Topic title="Beziehungen ändern">
        <p>Mit „Beziehung bearbeiten“ ändern Sie Art, Status, Heirat und Scheidung. Bei einer Eltern-Kind-Beziehung
          lassen sich beide Personen tauschen. Soll aus einer Partnerschaft eine andere Beziehung werden, müssen
          Angaben wie Heirat, Belege oder Medien vorher entfernt werden, damit nichts unbemerkt verloren geht.</p>
      </Topic>}
      <Topic title="Stammbaum bedienen">
        <ul>
          <li>Ein Klick wählt eine Person aus, ein Doppelklick öffnet ihre Seite.</li>
          <li>Verschieben: ziehen, scrollen oder Pfeiltasten.</li>
          <li>Zoomen: Schaltflächen, Strg + Mausrad oder die Tasten + und −. Die Taste 0 zeigt den ganzen Baum.</li>
          <li>„Ansicht“ zeigt alle, die nahe Familie, Ahnen oder Nachkommen der ausgewählten Person.</li>
          <li>„Fächer“ ordnet die Ahnen in Ringen um eine Person, Väter links, Mütter rechts. „Zur Mitte machen“ setzt den
            Fächer auf die ausgewählte Person.</li>
        </ul>
        <p>Bei mehr als 500 Personen erscheint ein Ausschnitt rund um die ausgewählte Person.</p>
      </Topic>
      {!inAndroidApp && <Topic title="Stammbaum drucken">
        <p>„Drucken“ über dem Stammbaum zeigt den eingestellten Ausschnitt als Blätter und nennt ihre Zahl. „Auf ein Blatt“
          passt vor allem für Ahnen. „Gut lesbar, mehrere Blätter“ druckt in voller Größe zum Zusammenkleben; die Blätter
          überlappen dafür um einen Zentimeter.</p>
        {place === 'desktop'
          ? <p>„Als PDF speichern“ legt die Blätter als Datei ab. „Ein großes Blatt (PDF)“ fasst alles auf einer Seite
            zusammen, etwa für den Copyshop.</p>
          : <p>Im Druckdialog des Browsers wählen Sie dasselbe Papier und 100 %. Dort lässt sich auch ein PDF speichern.</p>}
        <p>Private Personen werden weggelassen, durch „Privat“ ersetzt oder mitgedruckt, je nach Auswahl auf der Seite. Ihre Porträts erscheinen nur, wenn sie mitgedruckt werden. Das PDF ist
          nicht verschlüsselt.</p>
        <p>Der Fächer kommt immer auf ein Blatt. Für sieben Generationen nehmen Sie besser A3. Weggelassene private Personen
          und ihre Ahnen bleiben als leere Felder stehen.</p>
      </Topic>}
      <Topic title="Listen und Familienblatt">
        <p>„{inAndroidApp ? 'Liste anzeigen' : 'Liste drucken'}“ auf der Seite einer Person zeigt ihre Vorfahren, ihre
          Nachkommen oder ein Blatt für eine Familie. In der Ahnenliste hat der Vater die doppelte Nummer seines Kindes, die
          Mutter eine mehr. „siehe 12“ heißt, dass die Person bei Nummer 12 ausführlich steht.</p>
        <p>Notizen, Belege und Beteiligte kommen nur mit Häkchen dazu. Notizen und Belege können private Personen im Text nennen. Private
          Beteiligte fehlen beim Weglassen und beim Ersetzen.</p>
      </Topic>
      {editing && <Topic title="Gelöschtes zurückholen">
        <p>Direkt nach dem Löschen hilft „Rückgängig“. Später finden Sie Personen, Quellen, Belege, Archive, Aufgaben und
          Medien auf der jeweiligen Seite über „Entfernte Personen“ oder „Gelöschte …“. Ereignisse und Beteiligte stehen über
          der Personenliste unter „Gelöschte Ereignisse“. Gelöschte
          Beziehungen lassen sich nicht zurückholen.</p>
      </Topic>}
      <>
          {canManage && <Topic title="GEDCOM weitergeben">
            <p>Unter „Import und Export“ wählen Sie den Umfang und was mit privaten Personen geschieht. Ein
              Familienzweig enthält entweder die Vorfahren einer Person oder ihre Nachkommen mit deren Partnern. Kann etwas nicht mitgegeben werden, zeigt die App vorher eine Liste. Die Datei ist
              nicht verschlüsselt.</p>
          </Topic>}
          {place === 'desktop' && <Topic title="Auf mehreren Computern arbeiten">
            <p>Unter {path('sync')} verbinden Sie eigene Computer über einen gemeinsamen Ordner, etwa in
              OneDrive oder Google Drive. Beginnen Sie auf dem Gerät, dessen Stammbaum gelten soll. Auf jedem weiteren wählen Sie
              denselben Ordner und geben das Kennwort ein; ein dort vorhandener Stammbaum wird gesichert und ersetzt.</p>
            <p>Ihre eigenen Änderungen legt die App beim Start, kurz nach dem Speichern und beim Beenden im Ordner ab. Jede
              Minute sucht sie nach Änderungen anderer Geräte und fragt, ob sie diese übernehmen soll. Haben zwei Geräte
              dieselbe Angabe verschieden geändert, entscheiden Sie. GEDCOM-Dateien importieren Sie am besten nur auf
              einem Gerät, sonst können Personen doppelt erscheinen.</p>
            <p>Alte Dateien im Ordner räumt die App auf, sobald alle Geräte sie übernommen haben. Entfernen Sie Geräte, die
              Sie nicht mehr benutzen, unter {path('sync')} aus der Liste.</p>
            <p>Statt eines Ordners geht auch ein eigener Server mit der Docker-Version. Den Verbindungscode dafür legen Sie im
              Browser auf dem Server an, unter „Einstellungen → Geräte verbinden“.</p>
          </Topic>}
          {inAndroidApp && <Topic title="Mit anderen Geräten abgleichen">
            <p>Die App gleicht denselben Stammbaum über Ihren eigenen Server mit der Docker-Version ab. Legen Sie dort im Browser
              unter „Einstellungen → Geräte verbinden“ einen QR-Code an und scannen Sie ihn hier unter {path('sync')}. Ohne Kamera geht es mit einem Verbindungscode und dem Kennwort. Ein Stammbaum, der schon in der App liegt, wird dabei gesichert und ersetzt.</p>
            <p>Bearbeiten können Sie überall, auch ohne Verbindung. Erreicht das Handy den Server, etwa zu Hause, überträgt es
              Ihre Änderungen und fragt, ob es die der anderen übernehmen soll. Das geschieht beim Öffnen, kurz nach dem
              Speichern und jede Minute, solange die App offen ist. Haben zwei Geräte dieselbe Angabe verschieden geändert,
              entscheiden Sie.</p>
            <p>Geht das Handy verloren, widerrufen Sie seinen Zugang auf dem Server unter „Geräte verbinden“.</p>
          </Topic>}
          {place === 'desktop' && <Topic title="Gemeinsame Personen mit anderen Stammbäumen finden">
            <p>Mit Einladungen zum Personenabgleich erfahren Sie, ob in einem fremden Stammbaum wahrscheinlich dieselbe Person
              steht. Fügen Sie beide Einladungen unter {path('match')} ein und laden Sie danach hoch.</p>
            <p>Übertragen werden Kennzeichen, keine Namen oder Daten. Private und möglicherweise lebende Personen nehmen nicht
              teil. Nach Änderungen am Stammbaum laden Sie bitte erneut hoch, von selbst geschieht das nicht.</p>
            <p>Bei einem Treffer können Sie Kontaktangaben freigeben. Der andere sieht sie erst, wenn er ebenfalls zustimmt.</p>
          </Topic>}
          {place === 'server' && editing && <Topic title="Gemeinsam arbeiten">
            <p>Mehrere Personen können den Stammbaum gleichzeitig benutzen. Fremde Änderungen erscheinen nach spätestens
              einer Minute, aber nicht, solange ein Formular offen ist. Hat inzwischen jemand anderes etwas geändert, weist
              Sie die App beim Speichern darauf hin; ein zweiter Versuch übernimmt, was Sie geändert haben.</p>
            {canManage ? <p>Unter {path('sync')} gleicht der Server denselben Stammbaum mit Desktop-Apps und Handys ab.
              Legen Sie dafür unter {path('access', '')} je Gerät einen QR-Code oder einen Verbindungscode an. Verwandte und Bekannte
              laden Sie unter {path('accounts', '')} ein; sie sehen den Stammbaum im Browser.
              Geburtstage und andere Jahrestage geben Sie unter {path('reader', '')} für Home Assistant oder einen Kalender frei.</p>
              : <p>Import, Export, Sicherung und den Abgleich mit anderen Geräten übernimmt, wer den Server verwaltet.</p>}
          </Topic>}
          {canManage && <Topic title="Daten sichern">
            <p>Erstellen Sie unter „Sicherung“ regelmäßig eine Sicherung und bewahren Sie sie an einem anderen Ort auf,
              etwa auf einem USB-Stick. {place === 'desktop'
                ? 'Mit „Bilder und Dokumente mitsichern“ kommen die Bilder in den Ordner „Ancestry Bonsai Bilder“ daneben. '
                  + 'Bewahren Sie beides zusammen auf.'
                : 'Bilddateien sind darin nicht enthalten und müssen eigens gesichert werden.'} Das Wiederherstellen ersetzt den
              ganzen Bestand.</p>
          </Topic>}
      </>
      {place === 'desktop' && (
        <Topic title="Datenordner ändern">
          <p>Unter {path('storage')} zieht der Stammbaum in einen anderen Ordner um; der bisherige Stand bleibt als Kopie
            am alten Ort. Liegt im neuen Ordner schon ein Stammbaum, können Sie ihn öffnen. Bei der portablen Version
            liegen die Daten immer neben der Programmdatei.</p>
        </Topic>
      )}
      <Topic title="Datenschutz">
        {editing ? <p>{inAndroidApp ? appNote : storageNotes[place]}
          {' '}Kennzeichnen Sie lebende Personen als privat. Unter {link('Einstellungen')} lassen sich private Personen
          ausblenden.</p>
          : <p>Sie können den Stammbaum ansehen, aber nicht ändern. Private Personen und alles, was zu ihnen gehört, sind hier
            nicht enthalten. Fehlt etwas oder stimmt es nicht, wenden Sie sich an die Person, die den Stammbaum führt.</p>}
      </Topic>
    </div>
  )
}
