import { randomBytes } from 'node:crypto'
import { basename } from 'node:path'
import type { EventLog } from '../main/event-log'
import type { ServerConfig } from './config'
import { Tree } from './tree'

export const demoLimits = {
  /** Reicht für Stammbäume mit einigen Tausend Personen; ein Import hält alle anderen Besucher solange auf. */
  request: 1024 * 1024,
  database: 4 * 1024 * 1024,
  visitors: 25,
  idleMs: 60 * 60 * 1000,
  /** So lange ist ein Besucher sicher, auch wenn alle Plätze belegt sind. */
  keptMs: 10 * 60 * 1000
}

const treeNames: Record<string, string> = {
  mittelerde: 'Mittelerde', 'star-wars': 'Star Wars', 'game-of-thrones': 'Game of Thrones'
}

interface DemoTree {
  id: string
  name: string
  initial: Buffer
}

/**
 * Die Demo steht jedem offen. Deshalb arbeitet jeder Besucher auf seiner eigenen Kopie: Niemand sieht, was andere
 * eintragen oder hochladen. Eine Kopie verschwindet, wenn sie länger niemand benutzt, spätestens beim Neustart.
 */
export class DemoTrees {
  private readonly copies = new Map<string, { tree: Tree; id: string; used: number }>()

  private constructor(
    private readonly config: ServerConfig, private readonly log: EventLog, private readonly trees: DemoTree[],
    private readonly limits: typeof demoLimits
  ) {}

  static async load(config: ServerConfig, log: EventLog, limits = demoLimits): Promise<DemoTrees> {
    const trees: DemoTree[] = []
    for (const file of config.demoFiles ?? []) {
      const original = new Tree(config, log)
      try {
        await original.loadDemo(file)
        const id = basename(file, '.ged')
        trees.push({ id, name: treeNames[id] ?? id, initial: original.snapshot() })
      } finally {
        await original.close()
      }
    }
    return new DemoTrees(config, log, trees, limits)
  }

  /** Für die Auswahl; „wanted“ ist die gemerkte Wahl des Besuchers. */
  describe(visitor: string | undefined, wanted: string | undefined): { demoTrees?: Array<{ id: string; name: string }>; demoTree?: string } {
    if (this.trees.length < 2) return {}
    return {
      demoTrees: this.trees.map(({ id, name }) => ({ id, name })),
      demoTree: this.copies.get(visitor ?? '')?.id ?? (this.has(wanted) ? wanted : this.trees[0].id)
    }
  }

  has(id: unknown): id is string {
    return this.trees.some((tree) => tree.id === id)
  }

  /** Ersetzt die Kopie des Besuchers durch eine frische des gewählten Stammbaums. */
  select(visitor: string, id: string): Tree | undefined {
    if (this.copies.has(visitor)) this.remove(visitor)
    return this.find(visitor, id)
  }

  static newVisitor(): string {
    return randomBytes(32).toString('base64url')
  }

  static isVisitor(value: string | undefined): value is string {
    return /^[\w-]{43}$/.test(value ?? '')
  }

  /** Fehlt, wenn alle Plätze belegt sind. „wanted“ zählt nur, solange der Besucher noch keine Kopie hat. */
  find(visitor: string, wanted?: string, now = Date.now()): Tree | undefined {
    let copy = this.copies.get(visitor)
    if (!copy) {
      this.removeIdle(now)
      if (this.copies.size >= this.limits.visitors) {
        const [oldest, { used }] = [...this.copies].reduce((a, b) => b[1].used < a[1].used ? b : a)
        if (now - used < this.limits.keptMs) return undefined
        this.remove(oldest)
      }
      const { id, initial } = this.trees.find((tree) => tree.id === wanted) ?? this.trees[0]
      copy = { tree: new Tree(this.config, this.log, undefined, initial, this.limits.database), id, used: now }
      this.copies.set(visitor, copy)
    }
    copy.used = now
    return copy.tree
  }

  removeIdle(now = Date.now()): void {
    for (const [visitor, { used }] of this.copies) if (now - used >= this.limits.idleMs) this.remove(visitor)
  }

  private remove(visitor: string): void {
    const copy = this.copies.get(visitor)
    this.copies.delete(visitor)
    void copy?.tree.close().catch((error: unknown) => this.log.failure('app', 'demo-remove', error))
  }

  async close(): Promise<void> {
    const copies = [...this.copies.values()]
    this.copies.clear()
    await Promise.all(copies.map(({ tree }) => tree.close()))
  }
}
