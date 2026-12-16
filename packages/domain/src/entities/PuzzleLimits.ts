import { studyDaysBetween } from './StudyDay'
import { RUSH_DURATION_MS } from './PuzzleRush'

// What keeps puzzles from becoming an XP farm. The solution travels with the puzzle (as on
// Lichess: the board checks each move without a round trip), so the server cannot tell a solve
// from a lookup. It can hold the volume: only puzzles it served count, not faster than a person
// plays them, and the XP of a day has a ceiling.

// The opponent's move alone takes ~0.6 s on the board; no one reads and answers under 2 s.
export const PUZZLE_MIN_SOLVE_MS = 2000
// Puzzles can fill the default goal (20) and some more, never the whole day: with the sparring's
// 16 the day's XP still comes mostly from lessons and reviews for an ambitious goal.
export const PUZZLE_DAILY_XP_CAP = 30
// The quick mode pays on the client's word (its clock runs in the browser): one run's worth a day.
export const RUSH_DAILY_XP_CAP = 10
// A run's result arrives after its 3 minutes; this covers the network and a slow last move.
export const RUSH_GRACE_MS = 30_000

export type PuzzleAnswerVerdict = 'ok' | 'not-served' | 'too-fast'

export function judgePuzzleAnswer(servedAt: Date | null, now: Date): PuzzleAnswerVerdict {
  if (!servedAt) return 'not-served'
  if (now.getTime() - servedAt.getTime() < PUZZLE_MIN_SOLVE_MS) return 'too-fast'
  return 'ok'
}

export interface PuzzleXpEntry {
  at: Date
  xp: number
  rush: boolean
}

export interface PuzzleXpToday {
  total: number
  rush: number
}

// On the Brasília calendar, like the rest of the day (see StudyDay).
export function puzzleXpToday(entries: readonly PuzzleXpEntry[], now: Date): PuzzleXpToday {
  const today = entries.filter((e) => studyDaysBetween(e.at, now) === 0)
  return {
    total: today.reduce((sum, e) => sum + e.xp, 0),
    rush: today.filter((e) => e.rush).reduce((sum, e) => sum + e.xp, 0),
  }
}

export function capPuzzleXp(earned: number, today: PuzzleXpToday, rush = false): number {
  let left = PUZZLE_DAILY_XP_CAP - today.total
  if (rush) left = Math.min(left, RUSH_DAILY_XP_CAP - today.rush)
  return Math.max(0, Math.min(earned, left))
}

export interface RushRunState {
  startedAt: Date
  // Puzzles the API handed out for the run: no score can be above it.
  served: number
  finished: boolean
}

export type RushFinishVerdict = 'ok' | 'closed' | 'expired' | 'too-many'

export function judgeRushFinish(run: RushRunState, score: number, now: Date): RushFinishVerdict {
  if (run.finished) return 'closed'
  if (now.getTime() - run.startedAt.getTime() > RUSH_DURATION_MS + RUSH_GRACE_MS) return 'expired'
  if (score > run.served) return 'too-many'
  return 'ok'
}
