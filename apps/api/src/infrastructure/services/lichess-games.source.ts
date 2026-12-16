import { Injectable } from '@nestjs/common'
import {
  PlayerNotFoundError,
  type GameHistory,
  type GameHistoryQuery,
  type GameSpeed,
  type IGameHistorySource,
  type PlayedGame,
  type PlyEval,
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

interface LichessPlayer {
  user?: { name: string; id: string }
  rating?: number
}

interface LichessGame {
  id: string
  rated: boolean
  variant: string
  speed: string
  createdAt: number
  status: string
  players: { white: LichessPlayer; black: LichessPlayer }
  winner?: 'white' | 'black'
  opening?: { eco: string; name: string }
  moves?: string
  initialFen?: string
  analysis?: Array<{ eval?: number; mate?: number; best?: string }>
}

const SPEEDS: readonly GameSpeed[] = ['blitz', 'rapid', 'classical']
// Games that never really started say nothing about the opening.
const NOT_PLAYED = new Set(['created', 'started', 'aborted', 'noStart', 'unknownFinish'])
// Eval after Black's 10th move: the analysis has one entry per ply, the first after 1.
const EVAL_PLY_INDEX = 19
const MATE_CP = 1000

/**
 * Lichess game export (GET /api/games/user/{username}, NDJSON). Rated standard games of the
 * requested speeds, with the opening name and, for analysed games, the engine evaluations.
 * The export is read as it streams: Lichess may send it slower than its documented 25 games a
 * second, so when the deadline comes the diagnosis goes on with the games already received.
 */
@Injectable()
export class LichessGamesSource implements IGameHistorySource {
  private readonly client = new PlatformClient('lichess')
  private readonly cache = new TtlCache<GameHistory>(GAMES_CACHE_TTL_MS)

  async recentGames(query: GameHistoryQuery): Promise<GameHistory> {
    const username = query.username.toLowerCase()
    const speeds = SPEEDS.filter((s) => query.speeds.includes(s))
    const whole = query.wholeGames === true
    const key = `${username}|${query.maxGames}|${speeds.join(',')}|${whole ? 'whole' : 'opening'}`
    const cached = this.cache.get(key)
    if (cached) return cached

    const params = new URLSearchParams({
      max: String(query.maxGames),
      perfType: speeds.join(','),
      rated: 'true',
      opening: 'true',
      evals: 'true',
      moves: 'true',
    })
    const read = await this.client.getLines(
      `https://lichess.org/api/games/user/${encodeURIComponent(username)}?${params}`,
      'application/x-ndjson',
      query.gaveUp,
    )
    if (read === null) throw new PlayerNotFoundError('lichess', query.username)

    const history = { games: parseLichessLines(read.lines, username, whole), complete: read.complete }
    this.cache.set(key, history, !history.complete ? PARTIAL_GAMES_CACHE_TTL_MS : whole ? WHOLE_GAMES_CACHE_TTL_MS : GAMES_CACHE_TTL_MS)
    return history
  }
}

export function parseLichessLines(lines: string[], username: string, whole = false): PlayedGame[] {
  const player = username.toLowerCase()
  const games: PlayedGame[] = []
  for (const line of lines) {
    if (!line.trim()) continue
    const game = toPlayedGame(JSON.parse(line) as LichessGame, player, whole)
    if (game) games.push(game)
  }
  return games
}

function toPlayedGame(raw: LichessGame, player: string, whole: boolean): PlayedGame | null {
  if (raw.variant !== 'standard' || raw.initialFen || NOT_PLAYED.has(raw.status)) return null
  if (!SPEEDS.includes(raw.speed as GameSpeed) || !raw.moves || !raw.opening) return null

  const color = raw.players.white.user?.id === player ? 'white' : raw.players.black.user?.id === player ? 'black' : null
  if (!color) return null
  const me = raw.players[color]
  const opponent = raw.players[color === 'white' ? 'black' : 'white']
  // Games against the computer have no opponent rating, so no expected score.
  if (me.rating === undefined || opponent.rating === undefined) return null

  return {
    id: raw.id,
    url: `https://lichess.org/${raw.id}`,
    playedAt: new Date(raw.createdAt).toISOString(),
    speed: raw.speed as GameSpeed,
    playerColor: color,
    playerRating: me.rating,
    opponentRating: opponent.rating,
    result: !raw.winner ? 'draw' : raw.winner === color ? 'win' : 'loss',
    opening: {
      family: raw.opening.name.split(':')[0].trim(),
      name: raw.opening.name,
      eco: raw.opening.eco ?? null,
    },
    moves: raw.moves.split(' ').slice(0, whole ? MAX_WHOLE_GAME_PLIES : MAX_PLIES_KEPT),
    evalCpAfterOpening: evalAt(raw.analysis, EVAL_PLY_INDEX),
    ...(whole ? { plyEvals: plyEvals(raw.analysis) } : {}),
  }
}

// Every ply's evaluation, from White's side, with the move Lichess recommended where it judged
// the move a mistake. Null for a game never analysed there.
function plyEvals(analysis: LichessGame['analysis']): PlyEval[] | null {
  if (!analysis || analysis.length === 0) return null
  return analysis.slice(0, MAX_WHOLE_GAME_PLIES).map((entry) => ({
    cp: entry.eval ?? null,
    mate: entry.mate ?? null,
    best: entry.best ?? null,
  }))
}

function evalAt(analysis: LichessGame['analysis'], index: number): number | null {
  const entry = analysis?.[index]
  if (!entry) return null
  if (entry.eval !== undefined) return entry.eval
  if (entry.mate !== undefined) return entry.mate > 0 ? MATE_CP : -MATE_CP
  return null
}
