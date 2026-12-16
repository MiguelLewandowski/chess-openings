import { Injectable } from '@nestjs/common'
import {
  GameSourceUnavailableError,
  PlayerNotFoundError,
  type GameHistory,
  type GameHistoryQuery,
  type GameResult,
  type GameSpeed,
  type IGameHistorySource,
  type PlayedGame,
} from '@chess-openings/domain'
import {
  GAMES_CACHE_TTL_MS,
  MAX_PLIES_KEPT,
  MAX_WHOLE_GAME_PLIES,
  PARTIAL_GAMES_CACHE_TTL_MS,
  PlatformClient,
  WHOLE_GAMES_CACHE_TTL_MS,
  TtlCache,
} from './game-source-http'

interface ChessComPlayer {
  username: string
  rating: number
  result: string
}

interface ChessComGame {
  url: string
  pgn?: string
  end_time: number
  rated: boolean
  time_class: string
  rules: string
  white: ChessComPlayer
  black: ChessComPlayer
  eco?: string
}

// Chess.com has no classical pool; its slowest one (daily) stands in for it.
const SPEED_OF: Record<string, GameSpeed> = { blitz: 'blitz', rapid: 'rapid', daily: 'classical' }
// Result codes that end a game drawn (the rest are a win or one of the ways to lose).
const DRAW_RESULTS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'])
// Months fetched at most, newest first: enough for a casual player without hammering the API.
const MAX_MONTHS = 12
// The word that closes an opening family in Chess.com's names ("Sicilian Defense Najdorf...").
const FAMILY_END = /^(Defense|Opening|Game|Gambit|Attack|System|Countergambit)$/

/**
 * Chess.com Published-Data API: the monthly archives of a player, newest first, one request
 * at a time, until there are enough games. Past the deadline, or when a later month fails,
 * the months already read are the (partial) answer.
 */
@Injectable()
export class ChessComGamesSource implements IGameHistorySource {
  private readonly client = new PlatformClient('chesscom')
  private readonly cache = new TtlCache<GameHistory>(GAMES_CACHE_TTL_MS)

  async recentGames(query: GameHistoryQuery): Promise<GameHistory> {
    // Chess.com redirects mixed-case names; lowercase goes straight to the data.
    const username = query.username.toLowerCase()
    const whole = query.wholeGames === true
    const key = `${username}|${query.maxGames}|${[...query.speeds].sort().join(',')}|${whole ? 'whole' : 'opening'}`
    const cached = this.cache.get(key)
    if (cached) return cached

    const startedAt = Date.now()
    const base = `https://api.chess.com/pub/player/${encodeURIComponent(username)}/games`
    const archivesBody = await this.client.get(`${base}/archives`, 'application/json', query.gaveUp)
    if (archivesBody === null) throw new PlayerNotFoundError('chesscom', query.username)

    const archives = (JSON.parse(archivesBody) as { archives: string[] }).archives
    const games: PlayedGame[] = []
    let complete = true
    for (const monthUrl of archives.slice(-MAX_MONTHS).reverse()) {
      if (games.length >= query.maxGames) break
      if (games.length > 0 && Date.now() - startedAt >= this.client.deadlineMs) {
        complete = false
        break
      }
      let monthBody: string | null
      try {
        monthBody = await this.client.get(monthUrl, 'application/json', query.gaveUp)
      } catch (error) {
        if (!(error instanceof GameSourceUnavailableError) || games.length === 0) throw error
        complete = false
        break
      }
      if (monthBody === null) continue
      games.push(...parseChessComMonth(monthBody, username, query.speeds, whole))
    }

    const history = { games: games.slice(0, query.maxGames), complete }
    this.cache.set(key, history, !complete ? PARTIAL_GAMES_CACHE_TTL_MS : whole ? WHOLE_GAMES_CACHE_TTL_MS : GAMES_CACHE_TTL_MS)
    return history
  }
}

/** The games of one monthly archive, newest first. */
export function parseChessComMonth(body: string, username: string, speeds: GameSpeed[], whole = false): PlayedGame[] {
  const player = username.toLowerCase()
  const { games } = JSON.parse(body) as { games: ChessComGame[] }
  return games
    .map((raw) => toPlayedGame(raw, player, speeds, whole))
    .filter((game): game is PlayedGame => game !== null)
    .reverse()
}

function toPlayedGame(raw: ChessComGame, player: string, speeds: GameSpeed[], whole: boolean): PlayedGame | null {
  const speed = SPEED_OF[raw.time_class]
  if (!speed || !speeds.includes(speed) || raw.rules !== 'chess' || !raw.rated || !raw.pgn) return null
  // A game set up from a position (chess960-like starts, odds) is not an opening.
  if (/\[SetUp "1"\]/.test(raw.pgn)) return null

  const color = raw.white.username.toLowerCase() === player ? 'white' : raw.black.username.toLowerCase() === player ? 'black' : null
  if (!color) return null
  const me = raw[color]
  const opponent = raw[color === 'white' ? 'black' : 'white']

  const moves = movesFromPgn(raw.pgn)
  if (moves.length === 0) return null

  const ecoUrl = pgnTag(raw.pgn, 'ECOUrl') ?? raw.eco ?? null
  const name = ecoUrl ? openingNameFromUrl(ecoUrl) : 'Unknown'

  return {
    id: raw.url.split('/').pop() ?? raw.url,
    url: raw.url,
    playedAt: new Date(raw.end_time * 1000).toISOString(),
    speed,
    playerColor: color,
    playerRating: me.rating,
    opponentRating: opponent.rating,
    result: resultOf(me.result),
    opening: { family: openingFamily(name), name, eco: pgnTag(raw.pgn, 'ECO') },
    moves: moves.slice(0, whole ? MAX_WHOLE_GAME_PLIES : MAX_PLIES_KEPT),
    evalCpAfterOpening: null,
    // The public API sends no engine analysis: the browser runs its own.
    ...(whole ? { plyEvals: null } : {}),
  }
}

function resultOf(code: string): GameResult {
  if (code === 'win') return 'win'
  return DRAW_RESULTS.has(code) ? 'draw' : 'loss'
}

function pgnTag(pgn: string, tag: string): string | null {
  const match = pgn.match(new RegExp(`\\[${tag} "([^"]*)"\\]`))
  return match ? match[1] : null
}

// SAN moves of the main line: drop the tags, the {comments} (clocks), move numbers and result.
export function movesFromPgn(pgn: string): string[] {
  const body = pgn
    .replace(/^\[.*\]\s*$/gm, '')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\$\d+/g, ' ')
  return body
    .split(/\s+/)
    .map((token) => token.replace(/^\d+\.(\.\.)?/, ''))
    .filter((token) => token && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token))
}

// "https://www.chess.com/openings/Sicilian-Defense-Najdorf-Variation-6.Be3" → "Sicilian Defense
// Najdorf Variation": the slug up to the first move of the line it lists.
export function openingNameFromUrl(url: string): string {
  const slug = decodeURIComponent(url.split('/openings/')[1] ?? '').replace(/(\.\.\.|-\d+\.).*$/, '')
  const name = slug.split('-').filter(Boolean).join(' ')
  // Chess.com files games it cannot classify under "/openings/Undefined".
  return name && name !== 'Undefined' ? name : 'Unknown'
}

export function openingFamily(name: string): string {
  const words = name.split(' ')
  const end = words.findIndex((word) => FAMILY_END.test(word))
  return end >= 0 ? words.slice(0, end + 1).join(' ') : words.slice(0, 3).join(' ')
}
