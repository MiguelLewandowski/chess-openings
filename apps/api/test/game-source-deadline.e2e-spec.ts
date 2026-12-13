import { readFileSync } from 'fs'
import { resolve } from 'path'
import { GameSourceUnavailableError } from '@chess-openings/domain'
import { readLinesUntil } from '../src/infrastructure/services/game-source-http'
import { LichessGamesSource } from '../src/infrastructure/services/lichess-games.source'
import { ChessComGamesSource } from '../src/infrastructure/services/chesscom-games.source'
import { GAME_SOURCE_DEADLINE_MS_DEFAULT } from '../src/common/env'

// No network and no database: the platforms are fake streams, the clock is Jest's.
const encoder = new TextEncoder()

// One line every `everyMs`, like a slow export (Lichess from Railway sent ~5 games a second).
function slowStream(lines: string[], everyMs: number, failAfter?: number): ReadableStream<Uint8Array> {
  let sent = 0
  let cancelled = false
  return new ReadableStream<Uint8Array>({
    cancel() {
      cancelled = true
    },
    pull(controller) {
      return new Promise<void>((done) =>
        setTimeout(() => {
          if (cancelled) return done()
          if (failAfter !== undefined && sent >= failAfter) controller.error(new TypeError('socket hang up'))
          else if (sent >= lines.length) controller.close()
          else controller.enqueue(encoder.encode(`${lines[sent++]}\n`))
          done()
        }, everyMs),
      )
    },
  })
}

const silentStream = () => new ReadableStream<Uint8Array>({ pull: () => new Promise<void>(() => undefined) })

const numbered = (count: number) => Array.from({ length: count }, (_, i) => `{"n":${i + 1}}`)

// The recorded DrNykterstein export: 6 games, all of them kept by the parser.
const LICHESS_LINES = readFileSync(resolve(__dirname, 'fixtures', 'lichess-drnykterstein.ndjson'), 'utf8')
  .split('\n')
  .filter((line) => line.trim())
const lichessLines = (count: number) => Array.from({ length: count }, (_, i) => LICHESS_LINES[i % LICHESS_LINES.length])

beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }))
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('readLinesUntil', () => {
  it('golden: 200 lines at 5 a second and a 24 s deadline give the first 120, marked as cut', async () => {
    const read = readLinesUntil(slowStream(numbered(200), 200), 24_100)

    await jest.advanceTimersByTimeAsync(25_000)

    const { lines, end } = await read
    expect(end).toBe('deadline')
    expect(lines).toHaveLength(120)
    expect(lines[0]).toBe('{"n":1}')
    expect(lines[119]).toBe('{"n":120}')
  })

  it('returns every line when the body ends before the deadline', async () => {
    const read = readLinesUntil(slowStream(numbered(30), 200), 25_000)

    await jest.advanceTimersByTimeAsync(10_000)

    await expect(read).resolves.toEqual({ lines: numbered(30), end: 'done' })
  })

  it('keeps the last line without a newline and joins lines split across chunks', async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('{"a":1}\n{"b"'))
        controller.enqueue(encoder.encode(':2}\n\n{"c":3}'))
        controller.close()
      },
    })

    await expect(readLinesUntil(stream, 1_000)).resolves.toEqual({ lines: ['{"a":1}', '{"b":2}', '{"c":3}'], end: 'done' })
  })

  it('drops a line cut in half by the deadline', async () => {
    let step = 0
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        step += 1
        if (step === 1) controller.enqueue(encoder.encode('{"whole":1}\n{"half":'))
        return new Promise<void>(() => undefined)
      },
    })
    const read = readLinesUntil(stream, 1_000)

    await jest.advanceTimersByTimeAsync(1_000)

    await expect(read).resolves.toEqual({ lines: ['{"whole":1}'], end: 'deadline' })
  })

  it('keeps what arrived when the connection breaks midway', async () => {
    const read = readLinesUntil(slowStream(numbered(50), 100, 10), 25_000)

    await jest.advanceTimersByTimeAsync(5_000)

    const { lines, end } = await read
    expect(end).toBe('error')
    expect(lines).toHaveLength(10)
  })
})

describe('LichessGamesSource with a slow export', () => {
  const query = { username: 'DrNykterstein', maxGames: 200, speeds: ['blitz' as const, 'rapid' as const, 'classical' as const] }
  const respond = (body: ReadableStream<Uint8Array>) =>
    jest.spyOn(global, 'fetch').mockImplementation(async () => new Response(body, { status: 200 }))

  it('goes on with the games that arrived before the deadline instead of failing', async () => {
    respond(slowStream(lichessLines(200), 200))

    const result = new LichessGamesSource().recentGames(query)
    await jest.advanceTimersByTimeAsync(GAME_SOURCE_DEADLINE_MS_DEFAULT + 1_000)

    const { games, complete } = await result
    expect(complete).toBe(false)
    // 25 s at 5 games a second; every recorded game is kept by the parser.
    expect(games.length).toBeGreaterThanOrEqual(124)
    expect(games.length).toBeLessThanOrEqual(125)
  })

  it('fails only when nothing at all arrived', async () => {
    respond(silentStream())

    const result = new LichessGamesSource().recentGames(query)
    const assertion = expect(result).rejects.toBeInstanceOf(GameSourceUnavailableError)
    await jest.advanceTimersByTimeAsync(GAME_SOURCE_DEADLINE_MS_DEFAULT + 1_000)

    await assertion
  })

  it('keeps a partial answer for a minute only, so a later try can read more', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockImplementation(async () => new Response(slowStream(lichessLines(200), 200), { status: 200 }))
    const source = new LichessGamesSource()

    const first = source.recentGames(query)
    await jest.advanceTimersByTimeAsync(GAME_SOURCE_DEADLINE_MS_DEFAULT + 1_000)
    await first
    // A second click right away does not knock on Lichess again.
    await source.recentGames(query).catch(() => undefined)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    jest.advanceTimersByTime(61_000)
    const again = source.recentGames(query)
    await jest.advanceTimersByTimeAsync(GAME_SOURCE_DEADLINE_MS_DEFAULT + 1_000)
    await again
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('ChessComGamesSource when a later month fails', () => {
  it('answers with the months already read, marked as partial', async () => {
    jest.useRealTimers()
    const month = readFileSync(resolve(__dirname, 'fixtures', 'chesscom-hikaru-2026-11.json'), 'utf8')
    jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith('/archives')) {
        return new Response(
          JSON.stringify({ archives: ['https://api.chess.com/pub/player/hikaru/games/2026/10', 'https://api.chess.com/pub/player/hikaru/games/2026/11'] }),
        )
      }
      if (url.endsWith('/2026/11')) return new Response(month)
      return new Response('', { status: 503 })
    })

    const { games, complete } = await new ChessComGamesSource().recentGames({ username: 'Hikaru', maxGames: 200, speeds: ['blitz'] })

    expect(complete).toBe(false)
    expect(games).toHaveLength(3)
  })
})
