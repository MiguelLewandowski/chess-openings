import { GameSourceUnavailableError, type GamePlatform } from '@chess-openings/domain'
import { getGameSourceDeadlineMs } from '../../common/env'

// Both platforms ask for an identifiable User-Agent. The app's name only: no personal contact.
export const GAME_SOURCE_USER_AGENT = 'CasaPhilidor-diagnostico/0.1 (chess-openings)'

const REQUEST_TIMEOUT_MS = 30_000
// A streamed export must at least start answering within this time.
const FIRST_BYTE_TIMEOUT_MS = 20_000
// Lichess: "wait a full minute" after a 429. Chess.com gives no number; the same is safe.
const RATE_LIMIT_COOLDOWN_MS = 60_000

export interface LinesRead {
  lines: string[]
  // done: the body ended; deadline: cut by the deadline; error: the connection broke midway.
  end: 'done' | 'deadline' | 'error'
}

/**
 * Reads a newline-delimited body as it arrives, until it ends or `deadlineMs` pass. At the
 * deadline the read is cancelled and the complete lines read so far come back: a slow export
 * still yields what it managed to send. A line cut in half by the deadline is dropped.
 */
export async function readLinesUntil(body: ReadableStream<Uint8Array>, deadlineMs: number): Promise<LinesRead> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  const lines: string[] = []
  let pending = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<'deadline'>((resolve) => {
    timer = setTimeout(() => resolve('deadline'), Math.max(0, deadlineMs))
  })

  const keep = (chunk: string) => {
    pending += chunk
    const parts = pending.split('\n')
    pending = parts.pop() ?? ''
    for (const part of parts) if (part.trim()) lines.push(part)
  }

  try {
    for (;;) {
      const next = await Promise.race([reader.read(), deadline])
      if (next === 'deadline') {
        reader.cancel().catch(() => undefined)
        return { lines, end: 'deadline' }
      }
      if (next.done) break
      keep(decoder.decode(next.value, { stream: true }))
    }
  } catch {
    return { lines, end: 'error' }
  } finally {
    clearTimeout(timer)
  }

  keep(decoder.decode())
  if (pending.trim()) lines.push(pending)
  return { lines, end: 'done' }
}

// The whole app shares one queue per platform. Past these, a request is refused at once with a
// time to come back, instead of waiting minutes behind the others (a slow Lichess export takes
// up to the deadline). Chess.com reads a month per request, so it gets more per minute.
export interface PlatformLimits {
  maxPending: number
  perMinute: number
}

export const PLATFORM_LIMITS: Record<GamePlatform, PlatformLimits> = {
  lichess: { maxPending: 4, perMinute: 30 },
  chesscom: { maxPending: 6, perMinute: 120 },
}

// A caller that may give up while its request waits (the browser closed the connection).
export type GaveUp = () => boolean

/**
 * HTTP access to one platform: one request at a time (both platforms ask for serial access),
 * a timeout, a cooldown after a 429 so the app stops knocking while the platform is throttling
 * it, a short queue and a ceiling per minute.
 */
export class PlatformClient {
  private queue: Promise<unknown> = Promise.resolve()
  private blockedUntil = 0
  private pending = 0
  // When each request of the last minute was taken.
  private recent: number[] = []

  constructor(
    private readonly platform: GamePlatform,
    private readonly now: () => number = Date.now,
    // How long a streamed export may take, counted from the request, before it is cut short.
    readonly deadlineMs: number = getGameSourceDeadlineMs(),
    private readonly limits: PlatformLimits = PLATFORM_LIMITS[platform],
  ) {}

  /** Runs `request` after the ones already queued. A 404 resolves as null. */
  get(url: string, accept: string, gaveUp?: GaveUp): Promise<string | null> {
    return this.enqueue(() => this.fetchText(url, accept), gaveUp)
  }

  /**
   * Streams a newline-delimited export after the requests already queued. Returns every line
   * when the body ends within the deadline, and the lines read so far (complete: false) when
   * it does not. Fails only when nothing at all arrived. A 404 resolves as null.
   */
  getLines(url: string, accept: string, gaveUp?: GaveUp): Promise<{ lines: string[]; complete: boolean } | null> {
    return this.enqueue(() => this.fetchLines(url, accept), gaveUp)
  }

  private enqueue<T>(request: () => Promise<T>, gaveUp: GaveUp = () => false): Promise<T> {
    const refusal = this.refusal()
    if (refusal) return Promise.reject(refusal)
    this.pending += 1
    this.recent.push(this.now())
    const run = this.queue
      .then(() => {
        if (gaveUp()) throw new GameSourceUnavailableError(this.platform, 'cancelled')
        return request()
      })
      .finally(() => {
        this.pending -= 1
      })
    // The queue must survive a failed request.
    this.queue = run.catch(() => undefined)
    return run
  }

  // Why a new request cannot be taken now, with when to try again; null when it can.
  private refusal(): GameSourceUnavailableError | null {
    const now = this.now()
    this.recent = this.recent.filter((at) => now - at < 60_000)
    if (this.pending >= this.limits.maxPending) {
      // A request ahead takes up to the deadline, usually far less: ~15 s each is the estimate.
      return new GameSourceUnavailableError(this.platform, 'busy', Math.ceil((this.pending * Math.min(this.deadlineMs, 15_000)) / 1000))
    }
    if (this.recent.length >= this.limits.perMinute) {
      return new GameSourceUnavailableError(this.platform, 'busy', Math.max(1, Math.ceil((this.recent[0] + 60_000 - now) / 1000)))
    }
    return null
  }

  private async fetchText(url: string, accept: string): Promise<string | null> {
    const response = await this.open(url, accept, AbortSignal.timeout(REQUEST_TIMEOUT_MS))
    if (!response) return null
    try {
      return await response.text()
    } catch {
      throw new GameSourceUnavailableError(this.platform, 'timeout')
    }
  }

  private async fetchLines(url: string, accept: string): Promise<{ lines: string[]; complete: boolean } | null> {
    const startedAt = this.now()
    // Only the wait for the first byte is aborted by this signal; the body has its own deadline.
    const firstByte = new AbortController()
    const timer = setTimeout(
      () => firstByte.abort(new DOMException('first byte timeout', 'TimeoutError')),
      FIRST_BYTE_TIMEOUT_MS,
    )
    let response: Response | null
    try {
      response = await this.open(url, accept, firstByte.signal)
    } finally {
      clearTimeout(timer)
    }
    if (!response) return null
    if (!response.body) throw new GameSourceUnavailableError(this.platform, 'empty body')

    const { lines, end } = await readLinesUntil(response.body, this.deadlineMs - (this.now() - startedAt))
    if (lines.length === 0 && end !== 'done') {
      throw new GameSourceUnavailableError(this.platform, end === 'deadline' ? 'timeout' : 'network error')
    }
    return { lines, complete: end === 'done' }
  }

  // The response once its status is good; null for a missing player. Throws on the rest.
  private async open(url: string, accept: string, signal: AbortSignal): Promise<Response | null> {
    const waitMs = this.blockedUntil - this.now()
    if (waitMs > 0) {
      throw new GameSourceUnavailableError(this.platform, 'rate limited', Math.ceil(waitMs / 1000))
    }

    let response: Response
    try {
      response = await fetch(url, {
        headers: { Accept: accept, 'User-Agent': GAME_SOURCE_USER_AGENT },
        signal,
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
    return response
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

  delete(key: string): void {
    this.entries.delete(key)
  }

  set(key: string, value: T, ttlMs: number = this.ttlMs): void {
    this.entries.delete(key)
    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value
      if (oldest !== undefined) this.entries.delete(oldest)
    }
    this.entries.set(key, { value, expiresAt: this.now() + ttlMs })
  }
}

// Public game data changes as the player keeps playing; ten minutes spares the platforms a
// repeated diagnosis without showing a stale one for long.
export const GAMES_CACHE_TTL_MS = 10 * 60_000
// Whole games are read for "learn from your mistakes": the search, then the save of what the
// browser found minutes later. Half an hour keeps the save on the same games the student analysed
// (a new game played meanwhile would push an old one out of the last 20).
export const WHOLE_GAMES_CACHE_TTL_MS = 30 * 60_000
// A partial answer (the platform was slow) is kept only long enough to spare a double click:
// the next try after it may find the platform faster and read more games.
export const PARTIAL_GAMES_CACHE_TTL_MS = 60_000

// The opening is all the diagnosis reads; longer games are cut here.
export const MAX_PLIES_KEPT = 40

// A whole game, for "learn from your mistakes": past 150 moves a game is a rarity, and the cap
// keeps a freak one from weighing on the analysis.
export const MAX_WHOLE_GAME_PLIES = 300
