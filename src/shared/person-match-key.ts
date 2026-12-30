import { ristretto255_oprf } from '@noble/curves/ed25519.js'

/*
 * Blinde Schlüsselfunktion (VOPRF nach RFC 9497, ristretto255-SHA512).
 *
 * Ein gewöhnlicher Hash über Name und Geburtsdatum ließe sich durch Ausprobieren auflösen. Hier braucht jeder Versuch
 * den Schlüsseldienst. Der sieht nur verblindete Werte, also weder Klartext noch Kennzeichen. Der mitgelieferte Beweis
 * zeigt, dass er für alle denselben Schlüssel benutzt und niemanden über einen eigenen Schlüssel markiert.
 */
const { voprf } = ristretto255_oprf

export const keyBatchSize = 256

export interface KeyAnswer {
  evaluated: Uint8Array[]
  proof: Uint8Array
}

export interface MatchKeys {
  secretKey: Uint8Array
  publicKey: Uint8Array
}

export const createMatchKeys = (): MatchKeys => voprf.generateKeyPair()

/** Seite des Schlüsseldienstes. Er muss die Zahl der Werte je Konto begrenzen; das ist der Schutz vor dem Ausprobieren. */
export function answerKeyRequest({ secretKey, publicKey }: MatchKeys, blinded: Uint8Array[]): KeyAnswer {
  if (blinded.length === 0 || blinded.length > keyBatchSize) throw new Error('Die Anfrage hat eine ungültige Größe.')
  return voprf.blindEvaluateBatch(secretKey, publicKey, blinded)
}

/**
 * Seite des Geräts: ermittelt zu jedem Klartext das Kennzeichen. „publicKey“ muss aus der Einladung des Betreibers
 * stammen; vom Schlüsseldienst selbst übernommen, wäre der Beweis wertlos. „onBatch“ erhält jeden Teil sofort: Jede
 * Anfrage zählt zum Kontingent, deshalb sollte ein Abbruch nichts davon verlieren.
 */
export async function protectInputs(
  inputs: Iterable<string>, publicKey: Uint8Array, ask: (blinded: Uint8Array[]) => Promise<KeyAnswer>,
  onBatch: (tokens: Map<string, string>) => void = () => {}
): Promise<Map<string, string>> {
  const open = shuffle([...new Set(inputs)])
  const tokens = new Map<string, string>()
  for (let start = 0; start < open.length; start += keyBatchSize) {
    const batch = open.slice(start, start + keyBatchSize)
    const encoded = batch.map((input) => new TextEncoder().encode(input))
    const blinds = encoded.map((input) => voprf.blind(input))
    const { evaluated, proof } = await ask(blinds.map(({ blinded }) => blinded))
    if (evaluated.length !== batch.length) throw new Error('Der Schlüsseldienst hat unvollständig geantwortet.')
    const outputs = voprf.finalizeBatch(
      blinds.map((blind, index) => ({ input: encoded[index], ...blind, evaluated: evaluated[index] })), publicKey, proof
    )
    const found = new Map(outputs.map((output, index) => [batch[index], toToken(output)]))
    onBatch(found)
    for (const [input, token] of found) tokens.set(input, token)
  }
  return tokens
}

const toToken = (output: Uint8Array): string =>
  [...output.subarray(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join('')

/** Sonst ließe sich an der Reihenfolge ablesen, welche Werte zu einer Person gehören. */
function shuffle<T>(values: T[]): T[] {
  const random = crypto.getRandomValues.bind(crypto)
  return values.map((value) => ({ value, order: random(new Uint32Array(2)) }))
    .sort((left, right) => left.order[0] - right.order[0] || left.order[1] - right.order[1])
    .map(({ value }) => value)
}
