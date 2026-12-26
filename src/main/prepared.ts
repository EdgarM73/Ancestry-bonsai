import type Database from 'better-sqlite3'

const statements = new WeakMap<Database.Database, Map<string, Database.Statement>>()

/** Verwendet vorbereitete Befehle wieder; bei großen Importen kostet das Vorbereiten sonst die meiste Zeit. */
export function prepared(database: Database.Database, sql: string): Database.Statement {
  let known = statements.get(database)
  if (!known) statements.set(database, known = new Map())
  let statement = known.get(sql)
  if (!statement) known.set(sql, statement = database.prepare(sql))
  return statement
}
