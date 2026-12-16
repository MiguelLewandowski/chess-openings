// The quick mode, after Chess.com's Puzzle Rush: 3 minutes, as many as the student solves; three
// wrong answers end the run. It never moves the rating (as Rush and Lichess's Storm), so the
// student can risk speed. Puzzles climb from easy, like Storm's ladder.
export const RUSH_DURATION_MS = 3 * 60 * 1000
export const RUSH_MAX_MISTAKES = 3
export const RUSH_PUZZLES = 60
// No one solves more than one puzzle every 2 seconds for 3 minutes: above this the score is forged.
export const RUSH_MAX_SCORE = 90

// The easiest puzzles of the database sit around here.
const LADDER_FLOOR = 400
const LADDER_START_BELOW = 300
const LADDER_STEP = 25

// The rating of each puzzle of a run, in order.
export function rushLadder(playerRating: number, count: number = RUSH_PUZZLES): number[] {
  const start = Math.max(LADDER_FLOOR, playerRating - LADDER_START_BELOW)
  return Array.from({ length: count }, (_, i) => start + i * LADDER_STEP)
}

export const RUSH_XP_MAX = 10

// The score is the client's word (the run is on the clock in the browser), so the XP it can buy
// is small and capped, like a lesson's combo.
export function rushXp(score: number): number {
  return Math.min(RUSH_XP_MAX, Math.floor(Math.max(0, score) / 2))
}

export function isValidRushScore(score: number): boolean {
  return Number.isInteger(score) && score >= 0 && score <= RUSH_MAX_SCORE
}
