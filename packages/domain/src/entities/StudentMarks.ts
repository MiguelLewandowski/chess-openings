import { PAWN_QUEEN, isQueen } from './LessonPawn'
import { puzzleRatingShown } from './PuzzleRating'
import { isFullGame, isUnaidedGame, sparringOutcome, type GameHelp, type SparringEnding } from './SparringGame'

// What the profile keeps of a student: how strong they are at puzzles and three firsts, each with
// the position it happened on. All of it is read from what they already did; nothing is stored,
// paid or counted for it.

const DAY_MS = 24 * 60 * 60 * 1000
export const STRENGTH_COMPARED_DAYS = 30

export interface RatingPoint {
  // Rated answers up to this moment, this one included.
  ratedAttempts: number
  rating: number
}

export interface PuzzleStrength {
  // Null until there are enough rated answers for it to mean something (see puzzleRatingShown).
  rating: number | null
  ratedAttempts: number
  // The rating 30 days ago, under the same rule: a number that said nothing then says nothing now.
  monthAgo: number | null
}

export function strengthComparedAt(now: Date): Date {
  return new Date(now.getTime() - STRENGTH_COMPARED_DAYS * DAY_MS)
}

export function puzzleStrength(now: RatingPoint | null, before: RatingPoint | null): PuzzleStrength {
  const shown = (point: RatingPoint | null) => (point && puzzleRatingShown(point.ratedAttempts) ? point.rating : null)
  const rating = shown(now)
  return { rating, ratedAttempts: now?.ratedAttempts ?? 0, monthAgo: rating === null ? null : shown(before) }
}

export interface PawnStep {
  exerciseId: string
  // The square the pawn was left on; null in a practice from before pawns existed.
  rank: number | null
  at: Date
}

// The first pawn seen becoming a queen: the oldest practice that left one there, with the practice
// before it still short of it. A queen that was already one when pawns began has no day to tell.
// `steps` come oldest first.
export function firstPromotion(steps: readonly PawnStep[]): PawnStep | null {
  const left = new Map<string, number | null>()
  for (const step of steps) {
    const before = left.get(step.exerciseId)
    if (step.rank === PAWN_QUEEN && typeof before === 'number' && !isQueen(before)) return step
    left.set(step.exerciseId, step.rank)
  }
  return null
}

export interface FinishedGame extends GameHelp {
  startFen: string
  moveCount: number
  player: string
  ending: SparringEnding
  studentMoves: number
}

// A mate given to a bot in a game played to the end, with no help asked.
export function isOwnMate(game: FinishedGame): boolean {
  return game.ending === 'checkmate' && isFullGame(game) && isUnaidedGame(game) && sparringOutcome(game) === 'win'
}
