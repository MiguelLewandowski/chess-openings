import { readFileSync } from 'fs'
import { resolve } from 'path'
import { GameSourceUnavailableError, PlayerNotFoundError } from '@chess-openings/domain'
import { LichessGamesSource } from '../src/infrastructure/services/lichess-games.source'
import {
  ChessComGamesSource,
  movesFromPgn,
  openingFamily,
  openingNameFromUrl,
} from '../src/infrastructure/services/chesscom-games.source'
import { GAME_SOURCE_USER_AGENT } from '../src/infrastructure/services/game-source-http'

// Real responses recorded from the public APIs (trimmed to a few games): Lichess
// DrNykterstein (blitz, analysed) and Chess.com hikaru (November 2026).
const fixture = (name: string) => readFileSync(resolve(__dirname, 'fixtures', name), 'utf8')
const LICHESS = fixture('lichess-drnykterstein.ndjson')
const CHESSCOM_MONTH = fixture('chesscom-hikaru-2026-11.json')

const ALL_SPEEDS = ['blitz', 'rapid', 'classical'] as const

function mockFetch(handler: (url: string) => Response | Promise<Response>) {
  return jest.spyOn(global, 'fetch').mockImplementation(async (input) => handler(String(input)))
}

const text = (body: string, status = 200) => new Response(body, { status })

afterEach(() => jest.restoreAllMocks())

describe('LichessGamesSource (recorded fixture)', () => {
  it('reads whole games with the analysis of each ply for "learn from your mistakes"', async () => {
    mockFetch(() => text(LICHESS))

    const { games } = await new LichessGamesSource().recentGames({ username: 'DrNykterstein', maxGames: 50, speeds: [...ALL_SPEEDS], wholeGames: true })

    // The whole game, not only the opening's 40 plies; entry i of the analysis is after ply i.
    expect(games[0].moves).toHaveLength(80)
    expect(games[0].plyEvals).toHaveLength(80)
    expect(games[0].plyEvals?.[66]).toMatchObject({ best: 'd4c6' })
    expect(games[0].plyEvals?.[0]).toMatchObject({ best: null })
  })

  it('keeps the opening-only answer for the diagnosis (cut, without the per-ply analysis)', async () => {
    mockFetch(() => text(LICHESS))
    const { games } = await new LichessGamesSource().recentGames({ username: 'DrNykterstein', maxGames: 50, speeds: [...ALL_SPEEDS] })
    expect(games[0].moves).toHaveLength(40)
    expect(games[0].plyEvals).toBeUndefined()
  })

  it('reads the NDJSON export as games seen from the player', async () => {
    const fetchMock = mockFetch(() => text(LICHESS))

    const { games, complete } = await new LichessGamesSource().recentGames({ username: 'DrNykterstein', maxGames: 50, speeds: [...ALL_SPEEDS] })

    expect(games).toHaveLength(6)
    expect(complete).toBe(true)
    expect(games[0]).toMatchObject({
      id: 'L07dBpjM',
      url: 'https://lichess.org/L07dBpjM',
      speed: 'blitz',
      playerColor: 'black',
      playerRating: 3195,
      opponentRating: 2300,
      result: 'win',
      opening: { family: 'Polish Opening', name: "Polish Opening: King's Indian Variation", eco: 'A00' },
      evalCpAfterOpening: 24,
    })
    expect(games[0].moves.slice(0, 4)).toEqual(['b4', 'g6', 'Bb2', 'Nf6'])
    expect(games.map((g) => g.opening.family)).toContain("Queen's Gambit Declined")

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/api/games/user/drnykterstein?')
    expect(String(url)).toContain('perfType=blitz%2Crapid%2Cclassical')
    expect(String(url)).toContain('opening=true')
    const headers = init?.headers as Record<string, string>
    expect(headers.Accept).toBe('application/x-ndjson')
    expect(headers['User-Agent']).toBe(GAME_SOURCE_USER_AGENT)
    expect(GAME_SOURCE_USER_AGENT).not.toMatch(/@/)
  })

  it('keeps the answer in a short cache: the same request does not go out twice', async () => {
    const fetchMock = mockFetch(() => text(LICHESS))
    const source = new LichessGamesSource()

    await source.recentGames({ username: 'DrNykterstein', maxGames: 50, speeds: ['blitz'] })
    await source.recentGames({ username: 'drnykterstein', maxGames: 50, speeds: ['blitz'] })

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('reports a player that does not exist', async () => {
    mockFetch(() => text('{"error":"Not found"}', 404))

    await expect(
      new LichessGamesSource().recentGames({ username: 'nobody', maxGames: 50, speeds: ['blitz'] }),
    ).rejects.toBeInstanceOf(PlayerNotFoundError)
  })

  it('stops calling Lichess for a minute after a 429', async () => {
    const fetchMock = mockFetch(() => text('', 429))
    const source = new LichessGamesSource()

    await expect(source.recentGames({ username: 'a1', maxGames: 50, speeds: ['blitz'] })).rejects.toMatchObject({
      constructor: GameSourceUnavailableError,
      retryAfterSeconds: 60,
    })
    await expect(source.recentGames({ username: 'a2', maxGames: 50, speeds: ['blitz'] })).rejects.toBeInstanceOf(
      GameSourceUnavailableError,
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('ChessComGamesSource (recorded fixture)', () => {
  it('walks the monthly archives newest first and keeps rated games of the chosen speeds', async () => {
    const urls: string[] = []
    mockFetch((url) => {
      urls.push(url)
      if (url.endsWith('/archives')) {
        return text(JSON.stringify({
          archives: [
            'https://api.chess.com/pub/player/hikaru/games/2026/10',
            'https://api.chess.com/pub/player/hikaru/games/2026/11',
          ],
        }))
      }
      if (url.endsWith('/2026/11')) return text(CHESSCOM_MONTH)
      return text(JSON.stringify({ games: [] }))
    })

    const { games } = await new ChessComGamesSource().recentGames({ username: 'Hikaru', maxGames: 50, speeds: [...ALL_SPEEDS] })

    // The month has 3 rated blitz games, an unrated rapid one and a bullet one.
    expect(games).toHaveLength(3)
    expect(urls[0]).toBe('https://api.chess.com/pub/player/hikaru/games/archives')
    expect(urls[1]).toMatch(/2026\/11$/)
    // Newest first.
    expect(games[0].playedAt >= games[2].playedAt).toBe(true)

    const sicilian = games.find((g) => g.playerColor === 'black')
    expect(sicilian).toMatchObject({
      result: 'win',
      playerRating: 3457,
      opponentRating: 3097,
      opening: { family: 'Sicilian Defense', name: 'Sicilian Defense Kan Knight Variation' },
      evalCpAfterOpening: null,
    })
    expect(sicilian?.moves[1]).toBe('c5')
    expect(games.find((g) => g.result === 'draw')?.opening.family).toBe('Bishops Opening')
  })

  it('reports a player that does not exist', async () => {
    mockFetch(() => text('{"code":0,"message":"User not found."}', 404))

    await expect(
      new ChessComGamesSource().recentGames({ username: 'nobody', maxGames: 50, speeds: ['blitz'] }),
    ).rejects.toBeInstanceOf(PlayerNotFoundError)
  })

  it('reads moves and opening names out of the PGN and the ECO URL', () => {
    expect(movesFromPgn('[Event "x"]\n\n1. d4 {[%clk 0:03:00]} 1... Nf6 {[%clk 0:03:00]} 2. Bg5 1-0')).toEqual(['d4', 'Nf6', 'Bg5'])
    expect(openingNameFromUrl('https://www.chess.com/openings/Trompowsky-Attack-Classical-Defense-3.Nd2-h6')).toBe(
      'Trompowsky Attack Classical Defense',
    )
    expect(openingNameFromUrl('https://www.chess.com/openings/Sicilian-Defense-Kan-Knight-Variation...7.O-O')).toBe(
      'Sicilian Defense Kan Knight Variation',
    )
    expect(openingNameFromUrl('https://www.chess.com/openings/Undefined')).toBe('Unknown')
    expect(openingFamily('Trompowsky Attack Classical Defense')).toBe('Trompowsky Attack')
    expect(openingFamily('Queens Pawn Opening Chigorin Variation')).toBe('Queens Pawn Opening')
    expect(openingFamily('Caro Kann Defense Advance Variation')).toBe('Caro Kann Defense')
  })
})
