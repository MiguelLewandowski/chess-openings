import type { GameMistakeKind, GameMistakePiece } from '../entities/GameMistake'
import type { GamePlatform, GameSpeed, PieceColor, PlyEval } from '../services/IGameHistorySource'
import type { PuzzleResult } from '../entities/PuzzleRating'
import type { DailyGoalProgress } from '../entities/DailyGoal'
import type { LevelProgress } from '../entities/Level'

// One recent game handed to the browser for analysis. Nothing of it is stored: only the cards the
// student keeps (see GameMistakeCard).
export interface MistakeSourceGame {
  id: string
  url: string | null
  playedAt: string
  speed: GameSpeed
  playerColor: PieceColor
  // SAN from the initial position.
  moves: string[]
  // The platform's own analysis (Lichess, when the game was analysed there); null otherwise.
  evals: PlyEval[] | null
}

export interface MistakeGames {
  platform: GamePlatform
  username: string
  games: MistakeSourceGame[]
  // The platform was slow and only part of the games came back.
  partial: boolean
}

// What the browser found in one game: the ply of the student's move, the engine's better move and
// what the board rules call the mistake. The server checks it against the real game.
export interface FoundGameMistake {
  gameId: string
  ply: number
  bestMove: string
  kind: GameMistakeKind
  piece: GameMistakePiece | null
}

export interface SavedGameMistakes {
  // New cards stored; already known ones (same game and move) are not counted twice.
  saved: number
  // In positions the student already has an answer for: its review comes sooner, with no new card.
  inRepertoire: number
  // Found mistakes not kept, in all and by reason, so the student knows why.
  rejected: number
  refused: {
    // The game is no longer among the player's last ones (new games pushed it out).
    gameGone: number
    // The move or position did not match the real game.
    notConfirmed: number
    // Past the limit per game or per search.
    overLimit: number
  }
}

export interface GameMistakeCard {
  id: string
  // The position before the student's move.
  fen: string
  playerColor: PieceColor
  bestMove: string
  bestSan: string
  playedSan: string
  kind: GameMistakeKind
  piece: GameMistakePiece | null
  gameUrl: string | null
  platform: GamePlatform
  // The move number in the game ("Move 14"), for the sentence.
  moveNumber: number
}

export interface GameMistakeKindCount {
  kind: GameMistakeKind
  count: number
}

export interface GameMistakeOverview {
  total: number
  due: number
  // Most frequent first.
  byKind: GameMistakeKindCount[]
}

export interface GameMistakeNext {
  card: GameMistakeCard | null
  // Cards still due after this one.
  dueLeft: number
}

export interface GameMistakeAttemptOutcome {
  result: PuzzleResult
  xpEarned: number
  dailyCapReached: boolean
  // When the card comes back (ISO date).
  nextReview: string
  intervalDays: number
  dailyGoal: DailyGoalProgress
  streak: number
  levelAfter: LevelProgress
}
