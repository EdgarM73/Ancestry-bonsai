import type { AccessInfo } from './service'

/** Was die beiden Verwaltungsseiten unterscheidet. */
export interface AdminTexts {
  title: string
  /** Der andere Dienst, von dem jede Person ebenfalls eine Einladung braucht. */
  other: string
  /** Was beim Entfernen verloren geht. */
  removal: string
  publicKey?: string
}

export const keyServiceTexts = (publicKey: string): AdminTexts => ({
  title: 'Schlüsseldienst', other: 'Austauschserver', publicKey,
  removal: 'Diese Person kann danach keine neuen Kennzeichen mehr berechnen. Was sie beim Austauschserver hochgeladen hat, '
    + 'bleibt dort, bis Sie den Zugang auch dort entfernen.'
})

export const exchangeServiceTexts: AdminTexts = {
  title: 'Austauschserver', other: 'Schlüsseldienst',
  removal: 'Kennzeichen, Treffer und Kontaktangaben dieser Person werden sofort gelöscht. Das lässt sich nicht rückgängig machen.'
}

interface SignedIn {
  user: string
  formKey: string
}

const escape = (text: string): string => text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`)

const formatDay = (date: string): string =>
  new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString('de-DE', { dateStyle: 'medium', timeZone: 'UTC' })

const style = `
:root { color: #1b2f27; background: #f4f7f5; font: 16px/1.5 "Segoe UI", system-ui, sans-serif }
* { box-sizing: border-box }
body { margin: 0 }
header { display: flex; flex-wrap: wrap; gap: .5rem 1.5rem; align-items: center; justify-content: space-between;
  padding: .75rem 1.5rem; background: #1b3129; color: #fff }
header p { margin: 0 }
header form { display: flex; gap: 1rem; align-items: center }
main { max-width: 56rem; margin: 0 auto; padding: 1.5rem }
h1 { font-size: 1.5rem; margin: 0 0 1rem }
h2 { font-size: 1.15rem; margin: 0 0 .75rem }
section { margin-bottom: 1rem; padding: 1.25rem; border: 1px solid #cbd8d0; border-radius: 8px; background: #fff }
section > :first-child { margin-top: 0 }
section > :last-child { margin-bottom: 0 }
label { display: block; font-weight: 600; margin-bottom: .25rem }
input, textarea { width: 100%; padding: .6rem; border: 1px solid #71877b; border-radius: 5px; font: inherit }
textarea { font-family: ui-monospace, Consolas, monospace; resize: vertical }
.row { display: flex; flex-wrap: wrap; gap: .75rem; align-items: end }
.row > div { flex: 1 1 16rem }
button, .button { display: inline-block; padding: .6rem 1rem; border: 1px solid #71877b; border-radius: 5px; background: #fff;
  color: #1b2f27; font: inherit; text-decoration: none; cursor: pointer }
.primary { background: #17694a; border-color: #17694a; color: #fff }
.danger { background: #a3261d; border-color: #a3261d; color: #fff }
:focus-visible { outline: 3px solid #e0a100; outline-offset: 2px }
table { width: 100%; border-collapse: collapse }
th, td { padding: .6rem .5rem; border-bottom: 1px solid #dfe8e2; text-align: left; overflow-wrap: anywhere }
td:last-child, th:last-child { text-align: right }
.hint { color: #4c6257; font-size: .9rem }
.path { font-family: ui-monospace, Consolas, monospace; overflow-wrap: anywhere }
@media (max-width: 36rem) {
  thead { display: none }
  tr { display: block; padding: .5rem 0; border-bottom: 1px solid #dfe8e2 }
  td, td:last-child { display: block; padding: .15rem 0; border: 0; text-align: left }
  td[data-label]::before { content: attr(data-label) ": "; color: #4c6257 }
}`

/** „content“ ist HTML; alles Fremde darin muss vorher durch „escape“. */
function page({ title }: AdminTexts, nonce: string, heading: string, content: string, signedIn?: SignedIn): string {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${heading} – ${title}</title>
<style nonce="${nonce}">${style}</style></head><body>
<header><p><strong>Personenabgleich</strong> · ${title}</p>${signedIn ? `<form method="post" action="/abmelden">${key(signedIn)}
<span>${escape(signedIn.user)}</span><button>Abmelden</button></form>` : ''}</header>
<main><h1>${heading}</h1>${content}</main></body></html>`
}

const key = ({ formKey }: SignedIn): string => `<input type="hidden" name="formKey" value="${formKey}">`

export const signInPage = (texts: AdminTexts, nonce: string): string => page(texts, nonce, 'Verwaltung', `<section>
<p>Hier verwaltet der Betreiber, wer den ${texts.title} benutzen darf.</p>
<p><a class="button primary" href="/login">Anmelden</a></p></section>`)

export const messagePage = (texts: AdminTexts, nonce: string, message: string): string =>
  page(texts, nonce, 'Hinweis', `<section><p role="alert">${escape(message)}</p><p><a class="button" href="/">Zur Übersicht</a></p></section>`)

export function listPage(texts: AdminTexts, nonce: string, view: SignedIn & { accesses: AccessInfo[] }): string {
  const rows = view.accesses.map(({ id, name, createdAt, usedAt }) => `<tr><td><strong>${escape(name)}</strong></td>
<td data-label="Eingeladen">${formatDay(createdAt)}</td><td data-label="Zuletzt benutzt">${usedAt ? formatDay(usedAt) : 'noch nie'}</td>
<td><a class="button" href="/entfernen?id=${id}" aria-label="${escape(name)} entfernen">Entfernen</a></td></tr>`).join('\n')
  return page(texts, nonce, 'Zugänge', `<section><h2>Jemanden einladen</h2>
<form method="post" action="/einladen">${key(view)}<div class="row"><div><label for="name">Name</label>
<input id="name" name="name" maxlength="100" required autocomplete="off"></div><button class="primary">Einladung erstellen</button></div></form>
<p class="hint">Der Name dient nur Ihnen zum Wiedererkennen. Jede Person braucht auch eine Einladung vom ${texts.other}.</p></section>
<section><h2>Eingeladene (${view.accesses.length})</h2>${rows ? `<table><thead><tr><th>Name</th><th>Eingeladen</th>
<th>Zuletzt benutzt</th><th>Aktion</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Bisher ist niemand eingeladen.</p>'}</section>
${texts.publicKey ? `<section><h2>Öffentlicher Schlüssel</h2><p class="path">${escape(texts.publicKey)}</p>
<p class="hint">Der Austauschserver braucht ihn als Einstellung. Geheim ist er nicht.</p></section>` : ''}`, view)
}

export function invitationPage(
  texts: AdminTexts, nonce: string, view: SignedIn & { name: string; code: string; isRepeated: boolean }
): string {
  return page(texts, nonce, `Einladung für ${escape(view.name)}`, `<section>
<p><strong>Die Einladung erscheint nur jetzt.</strong> Geben Sie sie persönlich oder über einen vertrauenswürdigen Weg weiter. Wer
sie hat, kann den Zugang benutzen.</p>
<label for="code">Einladung zum ${texts.title}</label><textarea id="code" rows="4" readonly>${escape(view.code)}</textarea>
<p class="row"><button type="button" id="copy" class="primary">Kopieren</button><a class="button" href="/">Fertig</a>
<span id="copied" role="status"></span></p>
<p class="hint">Einzufügen in der App unter „Einstellungen → Personenabgleich“ im Feld „Einladung zum ${texts.title}“.</p>
${view.isRepeated ? `<p role="alert">Es gibt schon einen Zugang mit diesem Namen. Ersetzt die neue Einladung eine alte, entfernen Sie den
alten Zugang, sonst findet der Abgleich den eigenen Stammbaum dieser Person.</p>` : ''}</section>
<script nonce="${nonce}">
const code = document.getElementById('code')
document.getElementById('copy').addEventListener('click', async () => {
  const done = document.getElementById('copied')
  try {
    await navigator.clipboard.writeText(code.value)
    done.textContent = 'Kopiert.'
  } catch {
    code.select()
    done.textContent = 'Bitte mit Strg+C kopieren.'
  }
})
</script>`, view)
}

export const confirmPage = (texts: AdminTexts, nonce: string, view: SignedIn & { access: AccessInfo }): string =>
  page(texts, nonce, 'Zugang entfernen', `<section><p>Den Zugang von <strong>${escape(view.access.name)}</strong>, eingeladen
am ${formatDay(view.access.createdAt)}, entfernen?</p><p>${texts.removal}</p>
<form method="post" action="/entfernen" class="row">${key(view)}<input type="hidden" name="id" value="${view.access.id}">
<button class="danger">Zugang entfernen</button><a class="button" href="/">Abbrechen</a></form></section>`, view)
