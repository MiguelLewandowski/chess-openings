import type { OpeningDiagnosis } from '@chess-openings/domain'

// Where the share card gets its diagnosis. A link is often opened (or previewed by a robot)
// long after the diagnosis left the API's memory, so the card computes it again, and only
// falls back to the generic card when that fails (platform down, cards' budget spent).
export type CardSource = 'cached' | 'computed' | 'generic'

export interface CardDiagnosis {
  diagnosis: OpeningDiagnosis | null
  source: CardSource
  /** Lets shared caches serve repeated previews without redoing the work. */
  cacheControl: string
}

interface Fetchers {
  cached: () => Promise<OpeningDiagnosis | null>
  compute: () => Promise<OpeningDiagnosis | null>
}

const GENERIC: CardDiagnosis = { diagnosis: null, source: 'generic', cacheControl: 'public, max-age=60, s-maxage=300' }

function found(diagnosis: OpeningDiagnosis, source: 'cached' | 'computed'): CardDiagnosis {
  // A partial diagnosis (the platform hit its deadline) may come out whole on the next try.
  const cacheControl = diagnosis.partial ? 'public, max-age=600, s-maxage=600' : 'public, max-age=3600, s-maxage=86400'
  return { diagnosis, source, cacheControl }
}

export async function cardDiagnosis({ cached, compute }: Fetchers): Promise<CardDiagnosis> {
  const inMemory = await cached().catch(() => null)
  // In memory but without games: the player has nothing to diagnose, computing again won't help.
  if (inMemory) return inMemory.gamesAnalyzed > 0 ? found(inMemory, 'cached') : GENERIC

  const computed = await compute().catch(() => null)
  return computed && computed.gamesAnalyzed > 0 ? found(computed, 'computed') : GENERIC
}
