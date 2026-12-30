import type { Database as WasmHandle, Sqlite3Static } from '@sqlite.org/sqlite-wasm'

/**
 * Bildet die benutzten Funktionen von better-sqlite3 auf SQLite als WebAssembly nach, damit „src/main“ auch ohne Node
 * läuft. Verhalten und Meldungen entsprechen dem Vorbild; „sqlite.test.ts“ vergleicht beide.
 */
export class SqliteError extends Error {
  override readonly name = 'SqliteError'
  constructor(message: string, readonly code: string) {
    super(message)
  }
}

export interface RunResult {
  changes: number
  lastInsertRowid: number
}

type Row = Record<string, unknown>
type Mode = 'object' | 'pluck' | 'raw'

/** So viele vorbereitete Befehle bleiben offen; SQLite als WebAssembly räumt sie nicht von selbst auf. */
const maxPrepared = 200
const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
const encoder = new TextEncoder()

interface Prepared {
  readonly pointer: number
  readonly columns: number
  readonly parameters: string[]
  readonly readonly: boolean
  busy: boolean
}

export class Statement {
  private mode: Mode = 'object'
  readonly reader: boolean

  constructor(private readonly database: WasmDatabase, readonly source: string) {
    const prepared = database.acquire(source)
    this.reader = prepared.columns > 0
    database.release(source, prepared)
  }

  pluck(on = true): this {
    this.mode = on ? 'pluck' : 'object'
    return this
  }

  raw(on = true): this {
    this.mode = on ? 'raw' : 'object'
    return this
  }

  private assertReader(): void {
    if (!this.reader) throw new TypeError('This statement does not return data. Use run() instead')
  }

  run(...values: unknown[]): RunResult {
    return this.database.run(this.source, values)
  }

  get(...values: unknown[]): unknown {
    this.assertReader()
    for (const row of this.database.rows(this.source, values, this.mode, true)) return row
    return undefined
  }

  all(...values: unknown[]): unknown[] {
    this.assertReader()
    return [...this.database.rows(this.source, values, this.mode)]
  }

  iterate(...values: unknown[]): IterableIterator<unknown> {
    this.assertReader()
    return this.database.rows(this.source, values, this.mode, false, true)
  }
}

export interface WasmDatabaseOptions {
  /** Nach jedem Befehl, der etwas dauerhaft geändert hat. */
  onCommit?: () => void
  onClose?: () => void
}

export class WasmDatabase {
  open = true
  /** Offene „iterate“-Durchläufe; so lange darf wie beim Vorbild nichts anderes schreiben. */
  private iterating = 0
  private committed = false
  private readonly prepared = new Map<string, Prepared[]>()
  private preparedCount = 0

  constructor(
    private readonly sqlite3: Sqlite3Static, private readonly handle: WasmHandle, readonly name: string,
    private readonly options: WasmDatabaseOptions = {}
  ) {
    this.check(this.sqlite3.capi.sqlite3_extended_result_codes(this.pointer, 1))
    if (options.onCommit) {
      this.sqlite3.capi.sqlite3_commit_hook(this.pointer, () => {
        this.committed = true
        return 0
      }, 0)
    }
    // Gilt nur für neue Datenbanken und entspricht dem Desktop; eine Datei im Arbeitsspeicher kann die Größe später nicht wechseln.
    this.exec('PRAGMA page_size = 4096; PRAGMA foreign_keys = ON')
  }

  private get pointer(): number {
    if (!this.open) throw new TypeError('The database connection is not open')
    return this.handle.pointer as number
  }

  get inTransaction(): boolean {
    return this.sqlite3.capi.sqlite3_get_autocommit(this.pointer) === 0
  }

  private check(code: number): void {
    const { capi } = this.sqlite3
    if (code === capi.SQLITE_OK || code === capi.SQLITE_ROW || code === capi.SQLITE_DONE) return
    const extended = capi.sqlite3_extended_errcode(this.pointer)
    const name = capi.sqlite3_js_rc_str(extended) ?? capi.sqlite3_js_rc_str(code) ?? 'SQLITE_ERROR'
    throw new SqliteError(capi.sqlite3_errmsg(this.pointer), name)
  }

  private settle(): void {
    if (!this.committed || this.inTransaction) return
    this.committed = false
    this.options.onCommit?.()
  }

  private assertIdle(): void {
    if (this.iterating > 0) throw new TypeError('This database connection is busy executing a query')
  }

  /** Übersetzt genau einen Befehl. */
  private compile(sql: string): Prepared {
    const { capi, wasm } = this.sqlite3
    const bytes = encoder.encode(sql)
    const text = wasm.alloc(bytes.length + 1)
    const stack = wasm.pstack.pointer
    let pointer = 0
    try {
      wasm.heap8u().set(bytes, text)
      wasm.heap8u()[text + bytes.length] = 0
      const [target, tail] = wasm.pstack.allocPtr(2) as unknown as [number, number]
      let start = text
      // Kommentare und Leerraum vor dem Befehl ergeben für sich keinen Befehl.
      while (!pointer) {
        if (start >= text + bytes.length) throw new RangeError('The supplied SQL string contains no statements')
        this.check(capi.sqlite3_prepare_v3(this.pointer, start, -1, capi.SQLITE_PREPARE_PERSISTENT, target, tail))
        pointer = wasm.peekPtr(target) as number
        const next = wasm.peekPtr(tail) as number
        if (!pointer && next <= start) throw new RangeError('The supplied SQL string contains no statements')
        start = next
      }
      while (start < text + bytes.length) {
        this.check(capi.sqlite3_prepare_v3(this.pointer, start, -1, 0, target, tail))
        const extra = wasm.peekPtr(target) as number
        if (extra) {
          capi.sqlite3_finalize(extra)
          throw new RangeError('The supplied SQL string contains more than one statement')
        }
        const next = wasm.peekPtr(tail) as number
        if (next <= start) break
        start = next
      }
      const parameters = Array.from({ length: capi.sqlite3_bind_parameter_count(pointer) }, (_, index) =>
        capi.sqlite3_bind_parameter_name(pointer, index + 1) ?? '')
      return {
        pointer, parameters, columns: capi.sqlite3_column_count(pointer), busy: false,
        readonly: capi.sqlite3_stmt_readonly(pointer) !== 0
      }
    } catch (error) {
      if (pointer) capi.sqlite3_finalize(pointer)
      throw error
    } finally {
      wasm.pstack.restore(stack)
      wasm.dealloc(text)
    }
  }

  acquire(sql: string): Prepared {
    void this.pointer
    const known = this.prepared.get(sql)
    const entry = known?.pop()
    if (known?.length === 0) this.prepared.delete(sql)
    if (entry) this.preparedCount--
    return entry ?? this.compile(sql)
  }

  release(sql: string, entry: Prepared): void {
    const { capi } = this.sqlite3
    if (!this.open) return
    capi.sqlite3_reset(entry.pointer)
    capi.sqlite3_clear_bindings(entry.pointer)
    // Neu eingereiht steht der Befehl hinten; verworfen wird der am längsten nicht benutzte.
    const known = this.prepared.get(sql) ?? []
    this.prepared.delete(sql)
    this.prepared.set(sql, [...known, entry])
    if (++this.preparedCount <= maxPrepared) return
    const [oldest, entries] = this.prepared.entries().next().value!
    for (const { pointer } of entries) capi.sqlite3_finalize(pointer)
    this.preparedCount -= entries.length
    this.prepared.delete(oldest)
  }

  private bindOne(pointer: number, index: number, value: unknown): void {
    const { capi, wasm } = this.sqlite3
    if (value === null || value === undefined) this.check(capi.sqlite3_bind_null(pointer, index))
    // Wie das Vorbild immer als Kommazahl: In einer Textspalte steht danach „1.0“, und der Abgleich vergleicht das.
    else if (typeof value === 'number') this.check(capi.sqlite3_bind_double(pointer, index, value))
    else if (typeof value === 'bigint') this.check(capi.sqlite3_bind_int64(pointer, index, value))
    else if (typeof value === 'string' || value instanceof Uint8Array) {
      const bytes = typeof value === 'string' ? encoder.encode(value) : value
      const target = wasm.alloc(bytes.length || 1)
      wasm.heap8u().set(bytes, target)
      const bind = typeof value === 'string' ? capi.sqlite3_bind_text : capi.sqlite3_bind_blob
      this.check((bind as (...args: unknown[]) => number)(pointer, index, target, bytes.length, capi.SQLITE_WASM_DEALLOC))
    } else {
      throw new TypeError('SQLite3 can only bind numbers, strings, bigints, buffers, and null')
    }
  }

  private bind({ pointer, parameters }: Prepared, values: unknown[]): void {
    const isNamed = (value: unknown): value is Row => typeof value === 'object' && value !== null
      && !Array.isArray(value) && !(value instanceof Uint8Array)
      && [Object.prototype, null].includes(Object.getPrototypeOf(value) as object | null)
    const named = values.find(isNamed)
    const positional = values.filter((value) => !isNamed(value)).flat()
    let next = 0
    parameters.forEach((parameter, index) => {
      if (parameter && !/^\?\d/.test(parameter)) {
        const name = parameter.slice(1)
        if (!named || !Object.hasOwn(named, name)) throw new RangeError(`Missing named parameter "${name}"`)
        this.bindOne(pointer, index + 1, named[name])
      } else {
        if (next >= positional.length) throw new RangeError('Too few parameter values were provided')
        this.bindOne(pointer, index + 1, positional[next++])
      }
    })
    if (next < positional.length) throw new RangeError('Too many parameter values were provided')
  }

  private column(pointer: number, index: number): unknown {
    const { capi, wasm } = this.sqlite3
    const type = capi.sqlite3_column_type(pointer, index)
    if (type === capi.SQLITE_NULL) return null
    if (type === capi.SQLITE_INTEGER || type === capi.SQLITE_FLOAT) return capi.sqlite3_column_double(pointer, index)
    // Der Umweg über „exports“ liefert die Adresse; die bequeme Fassung hört beim ersten Nullzeichen auf.
    const start = Number(type === capi.SQLITE_TEXT
      ? (wasm.exports as Record<string, Function>)['sqlite3_column_text'](pointer, index)
      : capi.sqlite3_column_blob(pointer, index))
    const length = capi.sqlite3_column_bytes(pointer, index)
    const bytes = wasm.heap8u().subarray(start, start + length)
    return type === capi.SQLITE_TEXT ? decoder.decode(bytes) : Buffer.from(bytes)
  }

  * rows(sql: string, values: unknown[], mode: Mode, single = false, streaming = false): IterableIterator<unknown> {
    const { capi } = this.sqlite3
    const entry = this.acquire(sql)
    if (!entry.readonly) this.assertIdle()
    if (streaming) this.iterating++
    try {
      this.bind(entry, values)
      const { pointer, columns } = entry
      const names = mode === 'object'
        ? Array.from({ length: columns }, (_, index) => capi.sqlite3_column_name(pointer, index)) : []
      for (;;) {
        const code = capi.sqlite3_step(pointer)
        if (code !== capi.SQLITE_ROW) {
          this.check(code)
          break
        }
        if (mode === 'pluck') yield this.column(pointer, 0)
        else if (mode === 'raw') yield Array.from({ length: columns }, (_, index) => this.column(pointer, index))
        else {
          const row: Row = {}
          names.forEach((name, index) => { row[name] = this.column(pointer, index) })
          yield row
        }
        if (single) break
      }
    } finally {
      if (streaming) this.iterating--
      this.release(sql, entry)
    }
    this.settle()
  }

  run(sql: string, values: unknown[]): RunResult {
    const { capi } = this.sqlite3
    const entry = this.acquire(sql)
    try {
      if (!entry.readonly) this.assertIdle()
      this.bind(entry, values)
      const before = Number(capi.sqlite3_total_changes64(this.pointer))
      let code: number
      do code = capi.sqlite3_step(entry.pointer)
      while (code === capi.SQLITE_ROW)
      this.check(code)
      return {
        changes: Number(capi.sqlite3_total_changes64(this.pointer)) === before ? 0 : capi.sqlite3_changes(this.pointer),
        lastInsertRowid: Number(capi.sqlite3_last_insert_rowid(this.pointer))
      }
    } finally {
      this.release(sql, entry)
      if (this.open) this.settle()
    }
  }

  prepare(source: string): Statement {
    return new Statement(this, source)
  }

  exec(source: string): this {
    this.assertIdle()
    this.check(this.sqlite3.capi.sqlite3_exec(this.pointer, source, 0, 0, 0))
    this.settle()
    return this
  }

  pragma(source: string, { simple = false }: { simple?: boolean } = {}): unknown {
    const statement = this.prepare(`PRAGMA ${source}`)
    if (!statement.reader) {
      statement.run()
      return simple ? undefined : []
    }
    return simple ? statement.pluck().get() : statement.all()
  }

  /** Verschachtelte Aufrufe werden zu Sicherungspunkten: Ein innerer Fehler nimmt nur das Innere zurück. */
  transaction<Args extends unknown[], Result>(action: (...args: Args) => Result): (...args: Args) => Result {
    const savepoint = '`\t_bs3.\t`'
    return (...args) => {
      const isNested = this.inTransaction
      this.exec(isNested ? `SAVEPOINT ${savepoint}` : 'BEGIN')
      try {
        const result = action(...args)
        if (result instanceof Promise) throw new TypeError('Transaction function cannot return a promise')
        this.exec(isNested ? `RELEASE ${savepoint}` : 'COMMIT')
        return result
      } catch (error) {
        // Manche Fehler, etwa ein voller Speicher, haben schon alles zurückgenommen.
        if (this.inTransaction) this.exec(isNested ? `ROLLBACK TO ${savepoint}; RELEASE ${savepoint}` : 'ROLLBACK')
        throw error
      }
    }
  }

  /** Der ganze Inhalt als Datenbankdatei. */
  serialize(): Buffer {
    void this.pointer
    return Buffer.from(this.sqlite3.capi.sqlite3_js_db_export(this.handle))
  }

  receive(source: WasmDatabase): void {
    this.assertIdle()
    const { capi } = this.sqlite3
    const backup = capi.sqlite3_backup_init(this.pointer, 'main', source.pointer, 'main')
    if (!backup) this.check(capi.SQLITE_ERROR)
    const code = capi.sqlite3_backup_step(backup, -1)
    const finished = capi.sqlite3_backup_finish(backup)
    if (code !== capi.SQLITE_DONE || finished !== capi.SQLITE_OK) {
      throw new SqliteError('Der Bestand ließ sich nicht ersetzen.', capi.sqlite3_js_rc_str(finished || code) ?? 'SQLITE_ERROR')
    }
    this.settle()
  }

  close(): this {
    if (!this.open) return this
    this.assertIdle()
    for (const entries of this.prepared.values()) {
      for (const { pointer } of entries) this.sqlite3.capi.sqlite3_finalize(pointer)
    }
    this.prepared.clear()
    this.open = false
    this.handle.close()
    this.options.onClose?.()
    return this
  }
}

/** Öffnet den Inhalt einer Datenbankdatei im Arbeitsspeicher. */
export function openBytes(
  sqlite3: Sqlite3Static, bytes: Uint8Array | undefined, name = ':memory:', options: WasmDatabaseOptions = {}
): WasmDatabase {
  const { capi, oo1, wasm } = sqlite3
  const handle = new oo1.DB(':memory:', 'c')
  if (bytes && bytes.length > 0) {
    const pointer = wasm.alloc(bytes.length)
    const heap = wasm.heap8u()
    heap.set(bytes, pointer)
    // Eine Datei aus dem Desktop steht auf WAL; das kennt ein Speicher ohne gemeinsamen Zugriff nicht.
    if (heap[pointer + 18] === 2) heap.fill(1, pointer + 18, pointer + 20)
    const code = capi.sqlite3_deserialize(handle.pointer!, 'main', pointer, bytes.length, bytes.length,
      capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE)
    if (code !== capi.SQLITE_OK) {
      handle.close()
      throw new SqliteError('unable to open database file', capi.sqlite3_js_rc_str(code) ?? 'SQLITE_CANTOPEN')
    }
  }
  return new WasmDatabase(sqlite3, handle, name, options)
}

/** Ersetzt den Inhalt von „target“ in einer einzigen Transaktion; bei einem Abbruch bleibt der bisherige. */
export function copyDatabase(source: WasmDatabase, target: WasmDatabase): void {
  target.receive(source)
}
