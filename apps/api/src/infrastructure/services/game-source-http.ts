import { GameSourceUnavailableError, type GamePlatform } from '@chess-openings/domain'

// Both platforms ask for an identifiable User-Agent. The app's name only: no personal contact.
export const GAME_SOURCE_USER_AGENT = 'CasaPhilidor-diagnostico/0.1 (chess-openings)'

const REQUEST_TIMEOUT_MS = 30_000
// Lichess: "wait a full minute" after a 429. Chess.com gives no number; the same is safe.
const RATE_LIMIT_COOLDOWN_MS = 60_000

/**
 * HTTP access to one platform: one request at a time (both platforms ask for serial access),
 * a timeout, and a cooldown after a 429 so the app stops knocking while the platform is
 * throttling it.
 */
export class PlatformClient {
  private queue: Promise<unknown> = Promise.resolve()
  private blockedUntil = 0

  constructor(
    private readonly platform: GamePlatform,
    private readonly now: () => number = Date.now,
  ) {}

  /** Runs `request` after the ones already queued. A 404 resolves as null. */
  get(url: string, accept: string): Promise<string | null> {
    const run = this.queue.then(() => this.fetchText(url, accept))
    // The queue must survive a failed request.
    this.queue = run.catch(() => undefined)
    return run
  }

  private async fetchText(url: string, accept: string): Promise<string | null> {
    const waitMs = this.blockedUntil - this.now()
    if (waitMs > 0) {
      throw new GameSourceUnavailableError(this.platform, 'rate limited', Math.ceil(waitMs / 1000))
    }

    let response: Response
    try {
      response = await fetch(url, {
        headers: { Accept: accept, 'User-Agent': GAME_SOURCE_USER_AGENT },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    } catch (error) {
      const reason = error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network error'
      throw new GameSourceUnavailableError(this.platform, reason)
    }

    if (response.status === 404 || response.status === 410) return null
    if (response.status === 429) {
      this.blockedUntil = this.now() + RATE_LIMIT_COOLDOWN_MS
      throw new GameSourceUnavailableError(this.platform, 'rate limited', RATE_LIMIT_COOLDOWN_MS / 1000)
    }
    if (!response.ok) throw new GameSourceUnavailableError(this.platform, `HTTP ${response.status}`)

    try {
      return await response.text()
    } catch {
      throw new GameSourceUnavailableError(this.platform, 'timeout')
    }
  }
}

/** Small in-memory cache with a time to live; the oldest entry goes when it is full. */
export class TtlCache<T> {
  private readonly entries = new Map<string, { value: T; expiresAt: number }>()

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 200,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: string): T | undefined {
    const entry = this.entries.get(key)
    if (!entry) return undefined
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key)
      return undefined
    }
    return entry.value
  }

  set(key: string, value: T): void {
    this.entries.delete(key)
    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value
      if (oldest !== undefined) this.entries.delete(oldest)
    }
    this.entries.set(key, { value, expiresAt: this.now() + this.ttlMs })
  }
}

// Public game data changes as the player keeps playing; ten minutes spares the platforms a
// repeated diagnosis without showing a stale one for long.
export const GAMES_CACHE_TTL_MS = 10 * 60_000

// The opening is all the diagnosis reads; longer games are cut here.
export const MAX_PLIES_KEPT = 40
