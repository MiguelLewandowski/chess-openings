import type { SafetyColor, SafetyKind, SafetyPiece } from '../entities/SafetyDrill'
import type { PuzzleResult } from '../entities/PuzzleRating'
import type { DailyGoalProgress } from '../entities/DailyGoal'
import type { LevelProgress } from '../entities/Level'
import type { BoardPiece } from '../services/IBoardSafety'

export interface SafetyLastMove {
  uci: string
  san: string
  from: string
  to: string
}

// One question of the safety drill, as the board shows it. The answer is not in it: the server
// computes it again when the student answers.
export interface SafetyCard {
  id: string
  kind: SafetyKind
  // The position the student looks at.
  fen: string
  playerColor: 'white' | 'black'
  // The opponent's move just played (the "threat" question); null otherwise.
  lastMove: SafetyLastMove | null
}

export interface SafetyNext {
  card: SafetyCard | null
  // Cards still due today after this one.
  dueLeft: number
}

export interface SafetyOverview {
  total: number
  due: number
}

// Why a piece is or is not in danger, for the arrows and the sentence after the answer.
export interface SafetyPieceVerdict {
  square: string
  piece: SafetyPiece
  color: SafetyColor
  inDanger: boolean
  // Material the capturing side wins, in pawns (0 when taking does not pay).
  gain: number
  // How many pieces attack and defend the square directly (pinned ones included).
  attackers: number
  defenders: number
  // How many times the owner can really take back along the exchange (x-rays included, pinned
  // pieces left out).
  retakers: number
  // The piece that takes first and the one that takes back; null when there is none.
  attacker: BoardPiece | null
  defender: BoardPiece | null
  // An attacker that may not take (pinned, or the king facing a defended square).
  blocker: BoardPiece | null
}

export interface SafetyAttemptOutcome {
  result: PuzzleResult
  // The squares that were the answer, and what the student missed or tapped by mistake.
  answer: string[]
  missed: string[]
  extra: string[]
  // Every piece of the side that was asked about, attacked or not.
  pieces: SafetyPieceVerdict[]
  xpEarned: number
  dailyCapReached: boolean
  nextReview: string
  intervalDays: number
  dailyGoal: DailyGoalProgress
  streak: number
  levelAfter: LevelProgress
}
