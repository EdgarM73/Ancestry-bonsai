import { appendFileSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { AppSettings } from '../shared/types'

type Details = Record<string, string | number | boolean>

const maxBytes = 1024 * 1024

/**
 * Beschreibt einen Fehler ohne Stammdaten. Meldungen des Betriebssystems nennen Pfade, andere zitieren
 * Inhalte; deshalb bleibt davon nur, was vor dem ersten Zitat, Pfad oder der ersten Kennung steht.
 */
export function describeError(error: unknown): Details {
  if (error === undefined) return {}
  if (!(error instanceof Error)) return { error: typeof error }
  const { code, syscall } = error as NodeJS.ErrnoException
  const stack = (error.stack ?? '').split('\n').filter((line) => line.trim().startsWith('at '))
    .flatMap((line) => line.match(/([\w.-]+\.[cm]?[jt]s:\d+:\d+)\)?$/)?.[1] ?? []).slice(0, 5).join(' < ')
  return {
    error: error.name,
    ...(typeof code === 'string'
      ? { code, ...(syscall ? { syscall } : {}) }
      : { message: error.message.split(/["'„‚«»]|[a-z]:[\\/]|[\\/]{2}|\/\w|[\da-f]{8}-[\da-f]{4}-|\n/i)[0].trim().slice(0, 200) }),
    ...(stack ? { stack } : {})
  }
}

/** Örtliche Protokolldatei mit einem JSON-Eintrag je Zeile. Namen, Pfade und Notizen gehören nicht hinein. */
export class EventLog {
  level: AppSettings['logLevel'] = 'all'
  private reported = new WeakSet<Error>()

  /** Mit „output“ gehen die Einträge dorthin statt in eine Datei, etwa in die Ausgabe eines Containers. */
  constructor(readonly folder: string, private readonly output?: (line: string) => void) {}

  private get file(): string {
    return join(this.folder, 'ancestry-bonsai.log')
  }

  private get olderFile(): string {
    return join(this.folder, 'ancestry-bonsai.1.log')
  }

  private write(module: string, event: string, result: 'ok' | 'error', details: Details, started?: number): void {
    if (this.level === 'off' || (this.level === 'errors' && result === 'ok')) return
    const line = JSON.stringify({
      time: new Date().toISOString(), module, event, id: randomUUID(), result,
      ...(started === undefined ? {} : { durationMs: Math.round(performance.now() - started) }), ...details
    })
    if (this.output) {
      this.output(line)
      return
    }
    try {
      mkdirSync(this.folder, { recursive: true })
      if ((statSync(this.file, { throwIfNoEntry: false })?.size ?? 0) > maxBytes) renameSync(this.file, this.olderFile)
      appendFileSync(this.file, `${line}\n`)
    } catch {
      // Ein schreibgeschützter oder voller Datenträger darf die Arbeit mit der App nicht stören.
    }
  }

  success(module: string, event: string, details: Details = {}, started?: number): void {
    this.write(module, event, 'ok', details, started)
  }

  /** Hält jeden Fehler nur einmal fest, auch wenn er durch mehrere Stellen gereicht wird. */
  failure(module: string, event: string, error: unknown, started?: number): void {
    if (error instanceof Error) {
      if (this.reported.has(error)) return
      this.reported.add(error)
    }
    this.write(module, event, 'error', describeError(error), started)
  }

  /** Führt etwas aus und protokolliert Ergebnis und Dauer. */
  async run<T>(
    module: string, event: string, action: () => T | Promise<T>, describe: (result: T) => Details = () => ({})
  ): Promise<T> {
    const started = performance.now()
    try {
      const result = await action()
      this.success(module, event, describe(result), started)
      return result
    } catch (error) {
      this.failure(module, event, error, started)
      throw error
    }
  }

  clear(): void {
    for (const file of [this.file, this.olderFile]) rmSync(file, { force: true })
  }

  prepareFolder(): string {
    mkdirSync(this.folder, { recursive: true })
    return this.folder
  }
}
