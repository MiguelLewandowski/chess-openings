export type GamePlatform = 'lichess' | 'chesscom'

export const GAME_PLATFORMS: readonly GamePlatform[] = ['lichess', 'chesscom']

// Chess.com has no "classical" live pool: its slowest pool (daily, correspondence) plays that role.
export type GameSpeed = 'blitz' | 'rapid' | 'classical'

export const GAME_SPEEDS: readonly GameSpeed[] = ['blitz', 'rapid', 'classical']

export type PieceColor = 'white' | 'black'

export type GameResult = 'win' | 'draw' | 'loss'

// One finished game seen from the player being diagnosed.
export interface PlayedGame {
  id: string
  url: string | null
  playedAt: string
  speed: GameSpeed
  playerColor: PieceColor
  playerRating: number
  opponentRating: number
  result: GameResult
  opening: {
    // The opening without its variation ("Sicilian Defense"), in the platform's own naming.
    family: string
    name: string
    eco: string | null
  }
  // SAN moves from the initial position (the opening is all the diagnosis needs).
  moves: string[]
  // Engine evaluation after Black's 10th move, in centipawns from White's side; null when the
  // platform has no analysis for the game (Chess.com never sends one).
  evalCpAfterOpening: number | null
}

export interface GameHistoryQuery {
  username: string
  maxGames: number
  speeds: GameSpeed[]
}

export interface GameHistory {
  // Newest first.
  games: PlayedGame[]
  // false when the platform was too slow and only the games read before the deadline came back.
  complete: boolean
}

export interface IGameHistorySource {
  // Throws PlayerNotFoundError, or GameSourceUnavailableError when not even part of the games
  // arrived in time.
  recentGames(query: GameHistoryQuery): Promise<GameHistory>
}

export class PlayerNotFoundError extends Error {
  constructor(readonly platform: GamePlatform, readonly username: string) {
    super(`Player "${username}" not found on ${platform}.`)
    this.name = 'PlayerNotFoundError'
  }
}

// The platform refused (rate limit) or did not answer in time. `retryAfterSeconds` is how long
// to wait before trying again, when the platform says so.
export class GameSourceUnavailableError extends Error {
  constructor(readonly platform: GamePlatform, readonly reason: string, readonly retryAfterSeconds: number | null = null) {
    super(`${platform} unavailable: ${reason}`)
    this.name = 'GameSourceUnavailableError'
  }
}
