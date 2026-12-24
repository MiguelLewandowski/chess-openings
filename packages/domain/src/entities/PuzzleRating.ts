import { brasiliaDay } from './StudyReminder'

// The student's puzzle rating: Elo with a K that shrinks as attempts pile up, so a beginner's
// first answers move it fast and a settled rating stops jumping. Each rated attempt is a game
// between the student and the puzzle, as Lichess treats it (there with Glicko-2; Elo with a
// variable K gives the same shape with one number to store per student).

// Below Lichess's 1500 on purpose: the public starts from zero, and the easiest puzzles of the
// database sit around 400-600.
export const PUZZLE_START_RATING = 800
export const PUZZLE_RATING_FLOOR = 100
export const PUZZLE_RATING_CEIL = 3000

// Chess.com says its default difficulty is set so "most" puzzles are solved; the learning
// literature puts the sweet spot around 85% right (Wilson et al., 2019). 82% leaves a puzzle in
// five that makes the student think twice.
export const PUZZLE_TARGET_SUCCESS = 0.82
// Half-width of the rating band the next puzzle is drawn from.
export const PUZZLE_WINDOW = 100

// A puzzle the student was expected to solve this surely pays no XP: it would only farm the goal.
export const PUZZLE_TOO_EASY = 0.95
export const PUZZLE_SOLVED_XP = 3
export const PUZZLE_HINT_XP = 1
export const PUZZLE_COMBO_STEP = 5
export const PUZZLE_COMBO_MAX_XP = 2

// Until this many rated answers the number still jumps by up to 64 a puzzle: it says nothing yet,
// so the screens show how many are left instead.
export const PUZZLE_RATING_SHOWN_FROM = 10

export function puzzleRatingShown(ratedAttempts: number): boolean {
  return ratedAttempts >= PUZZLE_RATING_SHOWN_FROM
}

export interface PuzzlePlayer {
  rating: number
  // Attempts that moved the rating (first tries only), what K shrinks with.
  ratedAttempts: number
}

// What the student needed to finish the puzzle, counted on the board like a lesson practice.
export interface PuzzleRun {
  mistakes: number
  pieceHints: number
  revealedMoves: number
}

export type PuzzleResult = 'solved' | 'solved-with-hint' | 'failed'

// One wrong move fails the puzzle (as on Lichess and Chess.com): the student still finishes it to
// see the idea, but the rating has its answer.
export function puzzleResult({ mistakes, pieceHints, revealedMoves }: PuzzleRun): PuzzleResult {
  if (mistakes > 0 || revealedMoves > 0) return 'failed'
  return pieceHints > 0 ? 'solved-with-hint' : 'solved'
}

const SCORE: Record<PuzzleResult, number> = { solved: 1, 'solved-with-hint': 0.5, failed: 0 }

export function expectedPuzzleScore(playerRating: number, puzzleRating: number): number {
  return 1 / (1 + 10 ** ((puzzleRating - playerRating) / 400))
}

export function puzzleK(ratedAttempts: number): number {
  if (!puzzleRatingShown(ratedAttempts)) return 64
  if (ratedAttempts < 40) return 40
  return 24
}

export function ratePuzzle(player: PuzzlePlayer, puzzleRating: number, result: PuzzleResult): { rating: number; delta: number } {
  const expected = expectedPuzzleScore(player.rating, puzzleRating)
  const raw = Math.round(player.rating + puzzleK(player.ratedAttempts) * (SCORE[result] - expected))
  const rating = Math.min(PUZZLE_RATING_CEIL, Math.max(PUZZLE_RATING_FLOOR, raw))
  return { rating, delta: rating - player.rating }
}

// The puzzle rating the student solves with the given chance (the Elo curve solved for it).
export function targetPuzzleRating(playerRating: number, success: number = PUZZLE_TARGET_SUCCESS): number {
  return Math.round(playerRating + 400 * Math.log10(1 / success - 1))
}

export interface PuzzleWindow {
  target: number
  min: number
  max: number
}

// The band to draw the next puzzle from; `widen` grows it when the band holds nothing new.
export function puzzleWindow(playerRating: number, widen = 0): PuzzleWindow {
  const target = targetPuzzleRating(playerRating)
  const half = PUZZLE_WINDOW + widen
  return { target, min: target - half, max: target + half }
}

// XP only for a first try at a puzzle that was a real question for the student.
export function puzzleXp(result: PuzzleResult, expected: number, firstTry: boolean): number {
  if (!firstTry || expected > PUZZLE_TOO_EASY) return 0
  if (result === 'solved') return PUZZLE_SOLVED_XP
  if (result === 'solved-with-hint') return PUZZLE_HINT_XP
  return 0
}

// Counted by the server from the stored attempts, so it cannot be forged; capped like the combo
// of a lesson.
export function puzzleComboBonus(solvedInARow: number): number {
  if (!Number.isFinite(solvedInARow) || solvedInARow <= 0) return 0
  return Math.min(PUZZLE_COMBO_MAX_XP, Math.floor(solvedInARow / PUZZLE_COMBO_STEP))
}

// The same number for everyone all through a Brasília day (FNV-1a of the date), in the range of
// the puzzles' random key: the API takes the first puzzle at or after it.
export function dailyPuzzleSeed(now: Date = new Date()): number {
  let hash = 0x811c9dc5
  for (const char of brasiliaDay(now)) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash % 2 ** 31
}

// Puzzles are stored by rating band so a draw only walks the bands of its window, in the order of
// the random key: a range on the rating itself cannot use the key's order (a theme with no puzzle
// low down made the draw read the whole table).
export const PUZZLE_BAND_SIZE = 50

export function puzzleBand(rating: number): number {
  return Math.max(0, Math.floor(rating / PUZZLE_BAND_SIZE))
}

export function puzzleBands(min: number, max: number): number[] {
  const bands: number[] = []
  for (let b = puzzleBand(min); b <= puzzleBand(max); b++) bands.push(b)
  return bands
}
