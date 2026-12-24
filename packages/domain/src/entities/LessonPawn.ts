import { isEarlyPractice, isReviewDue, type SM2Result, type SM2State } from './UserProgress'
import { studyDaysBetween } from './StudyDay'
import { lessonVerdict, type GradedRun } from './LessonVerdict'

// Each opening lesson is a pawn of the student. It walks one square when its line is remembered
// on its day and becomes a queen when it was remembered about two weeks apart. It never goes
// back: forgetting brings the line back tomorrow, it does not take a square away.
//
//   2  at home ........... the line was never played (no progress row)
//   4  left home ......... played with help
//   5 .................... played whole, no move shown
//   6 .................... remembered the next day
//   7 .................... remembered a week later
//   8  a queen ........... remembered two weeks later
//
// Only the line of the lesson moves it: cards and tutorials do not. It lives beside SM-2 and
// never changes a date.
export type PawnRank = 2 | 4 | 5 | 6 | 7 | 8

export const PAWN_HOME = 2
export const PAWN_QUEEN = 8

// Days the line must have stayed away, before being remembered, to enter each square. The queen
// asks for 13 and not 14: a line graded 3 every time reaches 13 on its third interval, and at 14
// it would need a whole extra review.
const GAP_FOR = { 6: 1, 7: 6, 8: 13 } as const

export function isQueen(rank: number): boolean {
  return rank === PAWN_QUEEN
}

// Every square the pawn can stand on, for what comes from the database.
export function toPawnRank(value: number): PawnRank {
  if (value >= 8) return 8
  if (value === 5 || value === 6 || value === 7) return value
  return value < 4 ? PAWN_HOME : 4
}

export interface PawnRun extends GradedRun {
  // The line's state before the run; null when it was never played.
  before: SM2Result | null
}

export function walkPawn(rank: PawnRank, { quality, revealedMoves, before }: PawnRun, now: Date = new Date()): PawnRank {
  const out = rank === PAWN_HOME ? 4 : rank
  if (lessonVerdict({ quality, revealedMoves }) === 'almost') return out
  if (out === 4) return 5
  if (out === PAWN_QUEEN || before === null || isEarlyPractice(before, now)) return out
  return squareAfter(out, before.interval)
}

// The square a pawn stands on after its line is remembered at the end of this interval: the one
// ahead, or its own when the interval is still too short to prove more.
export function squareAfter(rank: PawnRank, interval: number): PawnRank {
  if (rank === PAWN_HOME || rank === 4) return 5
  if (rank === PAWN_QUEEN) return PAWN_QUEEN
  const next = (rank + 1) as 6 | 7 | 8
  return interval >= GAP_FOR[next] ? next : rank
}

// How long the line had been away when this run asked for it, for "you remembered it after 45
// days". Null when the run was not a review (the first time, or before its day).
export function daysAway(before: SM2Result | null, now: Date = new Date()): number | null {
  if (!before || !isReviewDue(before.nextReview, now)) return null
  return before.interval + studyDaysBetween(before.nextReview, now)
}

export interface PawnState {
  rank: PawnRank
  // The line waits for a review now, by the same rule as the queue.
  due: boolean
  // The square to light up: where remembering the line today takes the pawn. Its own square when
  // the review only holds it there; null when nothing is due.
  litSquare: PawnRank | null
  canWalk: boolean
}

export function pawnState(rank: PawnRank, { interval }: Pick<SM2State, 'interval'>, due: boolean): PawnState {
  const litSquare = due && rank !== PAWN_HOME ? squareAfter(rank, interval) : null
  return { rank, due, litSquare, canWalk: litSquare !== null && litSquare > rank }
}

export interface PawnCount {
  queens: number
  // Out of home and not a queen yet.
  onTheWay: number
  canWalk: number
}

export function countPawns(pawns: readonly Pick<PawnState, 'rank' | 'canWalk'>[]): PawnCount {
  return {
    queens: pawns.filter((p) => isQueen(p.rank)).length,
    onTheWay: pawns.filter((p) => p.rank !== PAWN_HOME && !isQueen(p.rank)).length,
    canWalk: pawns.filter((p) => p.canWalk).length,
  }
}
