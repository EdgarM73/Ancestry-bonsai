import type Database from 'better-sqlite3'
import { createHash } from 'node:crypto'
import { existsSync, rmSync } from 'node:fs'
import { errorMessage } from '../shared/error-message'
import {
  mayBeCompared, prepareUpload, rateReports, treeFeatures, tokensPerEntry, type PersonFeatures, type RatedMatch
} from '../shared/person-match'
import { isWorthNotice } from '../shared/person-match-index'
import {
  askKeyService, deleteEntries, entryBytes, fetchContacts, fetchMatches, fetchQuota, parseInvitation, setContact, uploadEntries,
  type Invitation, type MatchAccess, type RemoteContact, type RemoteMatch
} from '../shared/person-match-remote'
import type { MatchData, MatchDataEntry, MatchPartner, MatchPreview, MatchStatus } from '../shared/types'
import { MatchStore, type MatchConfig } from './match-store'
import type { ProtectInputs } from './match-worker-host'
import { listPeople, listRelationships } from './people-db'
import { changeMark, type KeyStore } from './sync-service'

export interface MatchServiceOptions {
  path: () => string
  database: () => Database.Database
  keys: KeyStore
  fetch?: MatchAccess['fetch']
  protect: ProtectInputs
  now?: () => Date
  onSuccess?: (action: string, details: Record<string, number>) => void
  onFailure?: (action: string, error: unknown) => void
}

interface Accesses {
  key: Invitation
  exchange: Invitation
}

interface Job {
  abort: AbortController
  done: Promise<void>
  progress: NonNullable<MatchStatus['progress']>
}

type FoundMatch = RatedMatch & { foundAt: string; isNotable: boolean }

const checkEveryMs = 60 * 60 * 1000
const notReady = 'Bitte zuerst die Einladungen annehmen.'
const uploadRunning = 'Es wird gerade hochgeladen. Bitte warten Sie, bis das fertig ist, oder halten Sie es an.'

const allInputs = (people: PersonFeatures[]): Set<string> =>
  new Set(people.flatMap(({ features }) => features.map(({ input }) => input)))

const matchKey = (match: RatedMatch): string => `match:${match.otherEntry}`
const contactKey = ({ partner, contact }: RemoteContact): string => `contact:${partner}:${contact}`

/** Die Seite der App im Personenabgleich. Hochgeladen wird nur auf Wunsch, nach Treffern fragt sie von selbst. */
export class MatchService {
  private store?: MatchStore
  private accesses?: Accesses
  private job?: Job
  private checking?: Promise<void>
  private checkedAt = -Infinity
  private problem?: string
  private found: FoundMatch[] = []
  private contacts: RemoteContact[] = []
  private counted?: { database: Database.Database; mark: string; withdrawn: number }
  /** Die zuletzt gezeigte Übersicht der Daten, je Person. */
  private shown = new Map<string, MatchDataEntry>()
  private closed = false

  constructor(private readonly options: MatchServiceOptions) {}

  private now(): Date {
    return this.options.now?.() ?? new Date()
  }

  /** Legt die Datei erst an, wenn jemand Einladungen annimmt. */
  private open(create = false): MatchStore | undefined {
    const path = this.options.path()
    if (!this.store && (create || existsSync(path))) this.store = new MatchStore(path)
    return this.store
  }

  private forget(): void {
    this.found = []
    this.contacts = []
    this.problem = undefined
    this.checkedAt = -Infinity
    this.counted = undefined
    this.shown = new Map()
  }

  private async loadAccesses(config: MatchConfig): Promise<Accesses | undefined> {
    if (!this.accesses && config.access) {
      const text = await this.options.keys.reveal(config.access)
      if (text) this.accesses ??= JSON.parse(text) as Accesses
    }
    return this.accesses
  }

  private async ready(): Promise<{ store: MatchStore; config: MatchConfig; key: MatchAccess; exchange: MatchAccess }> {
    const store = this.open()
    const config = store?.config
    const accesses = config && await this.loadAccesses(config)
    if (!store || !config || !accesses || this.store !== store) throw new Error(notReady)
    const { fetch } = this.options
    return { store, config, key: { ...accesses.key, fetch }, exchange: { ...accesses.exchange, fetch } }
  }

  /** Hochgeladene Personen, die nach heutigem Stand nicht mehr teilnehmen dürften. */
  private countWithdrawn(store: MatchStore): number {
    const database = this.options.database()
    try {
      const mark = changeMark(database)
      if (this.counted?.database !== database || this.counted.mark !== mark) {
        const allowed = new Set(listPeople(database).filter((person) => mayBeCompared(person, this.now())).map(({ id }) => id))
        this.counted = { database, mark, withdrawn: store.uploadedPeople().filter((id) => !allowed.has(id)).length }
      }
    } catch {
      // Beim Wiederherstellen einer Sicherung ist die Datenbank kurz geschlossen; gezählt wird beim nächsten Mal.
    }
    return this.counted?.withdrawn ?? 0
  }

  async status(): Promise<MatchStatus> {
    const empty = { matches: 0, news: 0 }
    let store: MatchStore | undefined
    let config: MatchConfig | undefined
    try {
      store = this.open()
      config = store?.config
    } catch (error) {
      if (!this.problem) this.options.onFailure?.('open', error)
      this.problem = 'Die Datei mit den Angaben zum Personenabgleich ist nicht lesbar.'
      return { state: 'broken', problem: this.problem, ...empty }
    }
    if (!store || !config) return { state: 'off', ...empty }
    const accesses = await this.loadAccesses(config)
    // Inzwischen kann die Teilnahme beendet worden sein.
    if (this.store !== store) return { state: 'off', ...empty }
    const { uploadedAt, unsent } = config
    if (accesses && uploadedAt && !this.job && this.now().getTime() - this.checkedAt >= checkEveryMs) void this.check()
    const current = store
    return {
      state: accesses ? 'ready' : 'locked',
      keyHost: new URL(config.keyOrigin).host, exchangeHost: new URL(config.exchangeOrigin).host,
      problem: this.problem,
      ...(this.job ? { progress: { ...this.job.progress } } : {}),
      ...(uploadedAt ? { uploadedAt, uploadedPeople: store.uploadedPeople().length } : {}),
      ...((uploadedAt || unsent) && !this.job ? { withdrawn: this.countWithdrawn(store) } : {}),
      ...(unsent && !this.job ? { unsent } : {}),
      matches: this.found.length,
      news: [...this.found.map(matchKey), ...this.contacts.filter(({ contact }) => contact !== undefined).map(contactKey)]
        .filter((key) => !current.isSeen(key)).length
    }
  }

  /** Nimmt beide Einladungen in beliebiger Reihenfolge an; nur die zum Schlüsseldienst enthält einen Schlüssel. */
  async accept(first: string, second: string): Promise<MatchStatus> {
    if (this.job) throw new Error(uploadRunning)
    const invitations = [parseInvitation(first), parseInvitation(second)]
    const key = invitations.find(({ publicKey }) => publicKey)
    const exchange = invitations.find(({ publicKey }) => !publicKey)
    if (!key || !exchange) {
      throw new Error(`Das sind zwei Einladungen zum ${key ? 'Schlüsseldienst' : 'Austauschserver'}. `
        + 'Sie brauchen von jedem der beiden Dienste eine.')
    }
    const { fetch } = this.options
    await Promise.all([fetchQuota({ ...key, fetch }), fetchContacts({ ...exchange, fetch })])
    const accesses = { key, exchange }
    const access = await this.options.keys.protect(JSON.stringify(accesses))
    if (this.job) throw new Error(uploadRunning)
    const store = this.open(true)!
    const account = createHash('sha256').update(`${exchange.origin} ${exchange.access}`).digest('hex')
    const before = store.config
    const isSame = before?.account === account && before.publicKey === key.publicKey
    store.replaceConfig({
      keyOrigin: key.origin, exchangeOrigin: exchange.origin, publicKey: key.publicKey!, account,
      ...(access ? { access } : {}), ...(isSame ? { uploadedAt: before.uploadedAt, unsent: before.unsent } : {})
    })
    this.accesses = accesses
    this.forget()
    this.options.onSuccess?.('accept', {})
    return this.status()
  }

  private features(): PersonFeatures[] {
    const database = this.options.database()
    return treeFeatures({ people: listPeople(database), relationships: listRelationships(database) }, this.now())
  }

  async preview(): Promise<MatchPreview> {
    const { store, key } = await this.ready()
    const { free } = await fetchQuota(key)
    const features = this.features()
    const known = store.tokens()
    return {
      people: listPeople(this.options.database()).length, participants: features.length,
      missing: [...allInputs(features)].filter((input) => !known.has(input)).length, free
    }
  }

  /** Stellt nur zusammen, was auf diesem Gerät liegt; das geht auch, bevor jemand teilnimmt. */
  data(planned: boolean): MatchData {
    const store = this.open()
    const config = store?.config
    const upload = store?.upload()
    const stored = new Map((upload?.entries ?? []).map(({ id, tokens }): [string, MatchDataEntry] => {
      const { personId, features } = upload!.local.get(id)!
      return [personId, {
        id, tokens: [...features].map(([token, { facts }]) => ({ token, facts })), padding: tokens.filter((token) => !features.has(token))
      }]
    }))
    if (planned) {
      const known = store?.tokens()
      this.shown = new Map(this.features().map(({ personId, features }) => {
        const before = stored.get(personId)
        return [personId, {
          ...(before ? { id: before.id } : {}),
          tokens: features.map(({ input, facts }) => ({ facts, ...(known?.has(input) ? { token: known.get(input)! } : {}) })),
          // Dieselben Zufallswerte wie zuletzt, siehe prepareUpload.
          padding: before?.padding.slice(0, tokensPerEntry - features.length) ?? []
        }]
      }))
    } else {
      if (!config?.uploadedAt && !config?.unsent) throw new Error('Es wurde noch nichts hochgeladen.')
      this.shown = stored
    }
    return {
      kind: planned ? 'planned' : config!.unsent ? 'unconfirmed' : 'sent',
      ...(!planned && !config!.unsent ? { sentAt: config!.uploadedAt } : {}),
      bytes: this.shown.size * entryBytes,
      people: [...this.shown].map(([personId, { tokens }]) => ({ personId, meaningful: tokens.length }))
    }
  }

  dataEntry(personId: string): MatchDataEntry {
    const entry = this.shown.get(personId)
    if (!entry) throw new Error('Die Übersicht ist nicht mehr aktuell. Bitte öffnen Sie sie noch einmal.')
    return entry
  }

  async startUpload(): Promise<MatchStatus> {
    await this.ready()
    if (!this.job) {
      this.problem = undefined
      const job: Job = { abort: new AbortController(), progress: { done: 0, total: 0, sending: false }, done: Promise.resolve() }
      this.job = job
      job.done = this.upload(job).catch((error) => {
        if (this.closed) return
        this.problem = job.abort.signal.aborted
          ? 'Das Hochladen wurde angehalten. Bereits berechnete Kennzeichen bleiben für das nächste Mal erhalten.'
          : errorMessage(error)
        if (!job.abort.signal.aborted) this.options.onFailure?.('upload', error)
      }).finally(() => {
        this.job = undefined
      })
    }
    return this.status()
  }

  private async upload({ abort: { signal }, progress }: Job): Promise<void> {
    const { store, config, key, exchange } = await this.ready()
    const database = this.options.database()
    let people: PersonFeatures[]
    // Das Rechnen kann Minuten dauern. Danach zählt der neue Stand, sonst ginge jemand hinaus, der inzwischen privat ist.
    for (;;) {
      signal.throwIfAborted()
      if (this.options.database() !== database) {
        throw new Error('Inzwischen wurde ein anderer Stammbaum geöffnet. Es wurde nichts hochgeladen.')
      }
      people = this.features()
      const known = store.tokens()
      const missing = [...allInputs(people)].filter((input) => !known.has(input))
      if (missing.length === 0) break
      progress.total = progress.done + missing.length
      await this.options.protect(missing, config.publicKey, (blinded) => askKeyService({ ...key, signal }, blinded), (tokens) => {
        store.addTokens(tokens)
        progress.done += tokens.size
      }, signal)
    }
    // Auch nach einem unbestätigten Versuch kann beim Server etwas liegen, das jetzt weg muss.
    if (people.length === 0 && !config.uploadedAt && !config.unsent) {
      throw new Error('Im Stammbaum gibt es noch niemanden, der verglichen werden kann.')
    }
    const upload = prepareUpload(people, store.tokens(), store.upload())
    // Vor dem Senden gespeichert: Geht die Antwort verloren, sendet der nächste Versuch genau dasselbe.
    store.saveUpload(upload)
    store.config = { ...config, unsent: true }
    this.counted = undefined
    progress.sending = true
    await uploadEntries(exchange, upload.entries, config.publicKey)
    store.config = { ...config, unsent: false, uploadedAt: this.now().toISOString() }
    store.keepTokens(allInputs(people))
    this.options.onSuccess?.('upload', { people: people.length })
    await this.check()
  }

  /** Hält das Rechnen an; ein begonnenes Senden läuft zu Ende, damit der Stand eindeutig bleibt. */
  async cancelUpload(): Promise<MatchStatus> {
    const { job } = this
    job?.abort.abort()
    await job?.done
    return this.status()
  }

  private rate(store: MatchStore, matches: RemoteMatch[]): FoundMatch[] {
    const reports = new Map(matches.map((match) => [match.id, match]))
    return rateReports(matches.map(({ entry, partner, id, tokens }) =>
      ({ entry, otherAccount: partner, otherEntry: id, tokens })), store.upload().local)
      .map((match) => {
        const { foundAt, tokens } = reports.get(match.otherEntry)!
        return { ...match, foundAt, isNotable: isWorthNotice(match.level, tokens.length) }
      })
  }

  private check(): Promise<void> {
    this.checking ??= this.runCheck().finally(() => {
      this.checking = undefined
    })
    return this.checking
  }

  private async runCheck(): Promise<void> {
    this.checkedAt = this.now().getTime()
    try {
      const { store, exchange } = await this.ready()
      const [matches, contacts] = await Promise.all([fetchMatches(exchange, true), fetchContacts(exchange)])
      if (this.store !== store || this.accesses?.exchange.access !== exchange.access) return
      this.found = this.rate(store, matches).filter(({ isNotable }) => isNotable)
      this.contacts = contacts
      this.problem = undefined
    } catch (error) {
      if (this.closed || !this.store) return
      const message = errorMessage(error)
      if (message !== this.problem) this.options.onFailure?.('check', error)
      this.problem = message
    }
  }

  /** Holt den neuesten Stand; was dabei gezeigt wird, gilt danach als angesehen. */
  async list(weak: boolean): Promise<MatchPartner[]> {
    const { store, exchange } = await this.ready()
    const [matches, contacts] = await Promise.all([fetchMatches(exchange, true), fetchContacts(exchange)])
    if (this.store !== store) throw new Error(notReady)
    const rated = this.rate(store, matches)
    this.found = rated.filter(({ isNotable }) => isNotable)
    const shown = weak ? rated : this.found
    store.markSeen([
      ...shown.map(matchKey), ...contacts.filter(({ contact }) => contact !== undefined).map(contactKey)
    ])
    this.contacts = contacts
    const partners = new Map(contacts.map(({ partner, allowed, contact }): [string, MatchPartner] =>
      [partner, { code: partner, number: 0, allowed, ...(contact === undefined ? {} : { contact }), matches: [] }]))
    for (const { otherAccount: code, otherEntry: id, personId, level, facts, foundAt } of shown) {
      const partner = partners.get(code) ?? { code, number: 0, allowed: false, matches: [] }
      partners.set(code, partner)
      partner.matches.push({ id, personId, level: level as 'possible' | 'likely', facts, foundAt })
    }
    return [...partners.values()].filter(({ matches: own, allowed }) => own.length > 0 || allowed)
      .map((partner) => ({ ...partner, number: store.partnerNumber(partner.code) }))
      .sort((one, other) => one.number - other.number)
  }

  /** Ohne „contact“ wird die Zustimmung zurückgezogen. */
  async setContact(partner: string, contact?: string): Promise<void> {
    if (contact !== undefined && !contact.trim()) throw new Error('Bitte Kontaktangaben eintragen.')
    await setContact((await this.ready()).exchange, partner, contact?.trim())
  }

  /** Löscht die Kennzeichen beim Austauschserver und alles, was dieses Gerät dazu gespeichert hat. */
  async leave(localOnly: boolean): Promise<MatchStatus> {
    this.job?.abort.abort()
    await this.job?.done
    if (!localOnly) await deleteEntries((await this.ready()).exchange)
    this.store?.close()
    this.store = undefined
    this.accesses = undefined
    this.forget()
    for (const suffix of ['', '-journal']) rmSync(this.options.path() + suffix, { force: true })
    this.options.onSuccess?.('leave', {})
    return this.status()
  }

  /** Beim Beenden der App; Kennzeichen sind stückweise gespeichert, deshalb geht nichts verloren. */
  close(): void {
    this.closed = true
    this.job?.abort.abort()
  }
}
