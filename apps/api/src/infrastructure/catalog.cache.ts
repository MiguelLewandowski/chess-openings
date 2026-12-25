import { TtlCache } from './services/game-source-http'

const CATALOG_TTL_MS = 60_000

// The part of the catalog that is the same for everyone (courses, covers), kept in memory: the
// home page and the library read it on every visit and it changes only on an import. Whoever
// changes it calls clear(); another process (a script, a second instance) is seen within a minute.
export class CatalogCache {
  // The promise is what is kept, so visitors arriving together share one query.
  private entries: TtlCache<Promise<unknown>>

  constructor(private readonly ttlMs: number = CATALOG_TTL_MS) {
    this.entries = new TtlCache(ttlMs)
  }

  remember<T>(key: 'openings' | 'covers' | 'minutes' | 'lesson-moves', load: () => Promise<T>): Promise<T> {
    const kept = this.entries.get(key) as Promise<T> | undefined
    if (kept) return kept
    const entries = this.entries
    const value = load()
    entries.set(key, value)
    // A failed read is not kept: the next visitor tries again.
    value.catch(() => entries.delete(key))
    return value
  }

  clear(): void {
    this.entries = new TtlCache(this.ttlMs)
  }
}
