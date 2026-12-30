import { tokensPerEntry, type MatchRating, type UploadEntry } from './person-match'

/** Ab so vielen gleichen Kennzeichen kann der Server beide Konten benachrichtigen, ohne deren Bedeutung zu kennen. */
export const strongOverlap = 6

/**
 * Ob die App von sich aus auf einen Treffer hinweist. Die Zahl allein genügt nicht: Wer Geburtstag, Todestag, Vorname
 * und Ort teilt, aber anders geschrieben wird, hat oft nur zwei gleiche Kennzeichen und ist doch dieselbe Person.
 */
export const isWorthNotice = (level: MatchRating['level'], sharedTokens: number): boolean =>
  level === 'likely' || (level === 'possible' && sharedTokens >= strongOverlap)

export interface MatchReport {
  entry: string
  otherAccount: string
  otherEntry: string
  /** Nur Kennzeichen, die der Empfänger selbst hochgeladen hat. */
  tokens: string[]
}

/**
 * Seite des Austauschservers: findet gleiche Kennzeichen verschiedener Konten und kann sie zählen. Was ein Kennzeichen
 * aussagt, wissen nur die beiden Geräte.
 */
export class MatchIndex {
  private readonly accounts = new Map<string, Map<string, string[]>>()
  private readonly owners = new Map<string, Array<{ account: string; entry: string }>>()

  /** Ersetzt alle Einträge des Kontos. */
  replace(account: string, entries: UploadEntry[]): void {
    const ids = new Set(entries.map((entry) => entry.id))
    if (ids.size !== entries.length || !entries.every(isValidEntry)) throw new Error('Die Einträge sind ungültig.')
    this.remove(account)
    this.accounts.set(account, new Map(entries.map(({ id, tokens }) => [id, [...tokens]])))
    for (const { id, tokens } of entries) {
      for (const token of tokens) {
        const owners = this.owners.get(token)
        if (owners) owners.push({ account, entry: id })
        else this.owners.set(token, [{ account, entry: id }])
      }
    }
  }

  remove(account: string): void {
    for (const token of new Set([...this.accounts.get(account)?.values() ?? []].flat())) {
      const others = this.owners.get(token)!.filter((owner) => owner.account !== account)
      if (others.length > 0) this.owners.set(token, others)
      else this.owners.delete(token)
    }
    this.accounts.delete(account)
  }

  reportsFor(account: string, minimum = 1): MatchReport[] {
    const reports = new Map<string, MatchReport>()
    for (const [entry, tokens] of this.accounts.get(account) ?? []) {
      for (const token of tokens) {
        for (const other of this.owners.get(token)!) {
          if (other.account === account) continue
          const key = JSON.stringify([entry, other.account, other.entry])
          const report = reports.get(key)
          if (report) report.tokens.push(token)
          else reports.set(key, { entry, otherAccount: other.account, otherEntry: other.entry, tokens: [token] })
        }
      }
    }
    return [...reports.values()].filter(({ tokens }) => tokens.length >= minimum)
  }
}

function isValidEntry({ id, tokens }: UploadEntry): boolean {
  return /^[0-9a-f-]{36}$/.test(id) && tokens.length === tokensPerEntry
    && new Set(tokens).size === tokens.length && tokens.every((token) => /^[0-9a-f]{32}$/.test(token))
}
