import { GameSourceUnavailableError } from '@chess-openings/domain'
import { PlatformClient } from '../src/infrastructure/services/game-source-http'
import { LichessGamesSource } from '../src/infrastructure/services/lichess-games.source'

// A fetch that answers only when the test lets it, to hold requests in the queue.
function heldFetch() {
  const releases: (() => void)[] = []
  const urls: string[] = []
  const spy = jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
    urls.push(String(input))
    await new Promise<void>((resolve) => releases.push(resolve))
    return new Response('{}', { status: 200 })
  })
  const releaseAll = async () => {
    while (releases.length > 0 || spy.mock.calls.length < urls.length) {
      releases.shift()?.()
      await new Promise((r) => setTimeout(r, 0))
    }
  }
  return { urls, releases, releaseAll }
}

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('PlatformClient limits', () => {
  it('refuses a request when too many are already waiting, saying when to come back', async () => {
    const held = heldFetch()
    const client = new PlatformClient('lichess', Date.now, 30_000, { maxPending: 2, perMinute: 100 })
    const first = client.get('https://x/1', 'application/json')
    const second = client.get('https://x/2', 'application/json')
    const third = client.get('https://x/3', 'application/json')

    await expect(third).rejects.toMatchObject({ name: 'GameSourceUnavailableError', reason: 'busy' })
    await third.catch((error: GameSourceUnavailableError) => expect(error.retryAfterSeconds).toBeGreaterThan(0))

    await new Promise((r) => setTimeout(r, 0))
    held.releases.shift()?.()
    await first
    await new Promise((r) => setTimeout(r, 0))
    held.releases.shift()?.()
    await second
    // Once the queue drained, a new request is taken again.
    const fourth = client.get('https://x/4', 'application/json')
    await new Promise((r) => setTimeout(r, 0))
    held.releases.shift()?.()
    await expect(fourth).resolves.toBe('{}')
  })

  it('holds a ceiling of requests per minute for the whole app', async () => {
    jest.spyOn(global, 'fetch').mockImplementation(async () => new Response('{}', { status: 200 }))
    let now = 1_000_000
    const client = new PlatformClient('chesscom', () => now, 30_000, { maxPending: 10, perMinute: 2 })
    await client.get('https://x/1', 'application/json')
    await client.get('https://x/2', 'application/json')
    const refused = client.get('https://x/3', 'application/json')
    await expect(refused).rejects.toMatchObject({ reason: 'busy' })
    await refused.catch((error: GameSourceUnavailableError) => expect(error.retryAfterSeconds).toBe(60))

    now += 61_000
    await expect(client.get('https://x/4', 'application/json')).resolves.toBe('{}')
  })

  it('never sends a request whose caller gave up while it waited in the queue', async () => {
    const held = heldFetch()
    const client = new PlatformClient('lichess', Date.now, 30_000, { maxPending: 5, perMinute: 100 })
    let gaveUp = false
    const first = client.get('https://x/first', 'application/json')
    const abandoned = client.get('https://x/abandoned', 'application/json', () => gaveUp)
    gaveUp = true
    await new Promise((r) => setTimeout(r, 0))
    held.releases.shift()?.()
    await first

    await expect(abandoned).rejects.toMatchObject({ reason: 'cancelled' })
    expect(held.urls).toEqual(['https://x/first'])
  })
})

describe('whole games kept for the save', () => {
  it('reads the games once for the search and the save within half an hour', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-16T12:00:00Z'), doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'queueMicrotask', 'nextTick'] })
    const fetchMock = jest.spyOn(global, 'fetch').mockImplementation(async () => new Response('', { status: 200 }))
    const source = new LichessGamesSource()
    const query = { username: 'someone', maxGames: 20, speeds: ['blitz' as const], wholeGames: true }
    await source.recentGames(query)
    jest.setSystemTime(new Date('2026-12-16T12:25:00Z'))
    await source.recentGames(query)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
