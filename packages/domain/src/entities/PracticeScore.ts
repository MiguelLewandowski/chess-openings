import type { SM2State } from './UserProgress'

// XP RULE (the one place it lives; anything else that pays XP for practice should reuse it).
// XP pays real effort, not repetition: a line learned for the first time pays the most, a
// review pays by how hard the line still is, and a mistake the student corrects in a review is
// learning, so it does not cost XP. Per run, before the capped combo bonus:
//
//   new line ........ 2 XP per quality point (up to 10) + 5 for a perfect run = up to 15
//   hard review ..... 2 XP per quality point, up to 10 (interval under a week: the line is still
//                     being learned)
//   firm review ..... 1 XP per quality point, up to 5 (a week or more of interval: the student
//                     already knows it)
//   corrected mistake in a review: up to 2 per run give back the points they took, never more
//                     than the same line pays played clean
//   early practice (before the review is due): half of the total
//
// Before this rule every run paid like a new line, so two easy reviews (30 XP) beat the default
// daily goal of 20 on their own: the XP "farm" Duolingo had to fix. The rule only applies from
// now on; XP already earned is stored as a number and never recomputed.

// How a practice run went: what the student needed to get through the line.
export interface PracticeAttempt {
  // Moves played that were legal but not the line. An alternative the lesson accepts (see
  // PracticeMove) is a right move, never one of these.
  mistakes: number
  // Hints that only showed which piece to move.
  pieceHints: number
  // Hints that showed the whole move.
  revealedMoves: number
  // Longest run of the student's moves played right in a row, with no mistake or hint between
  // them. Optional: older clients do not report it, and then there is no combo bonus.
  bestCombo?: number
}

// Penalty points per event. A revealed move weighs 2 because the student recalled nothing.
export const PRACTICE_PENALTY = { mistake: 1, pieceHint: 1, revealedMove: 2 } as const

export const PERFECT_RUN_BONUS_XP = 5

// How well a run went (0–5): 5 minus the penalty points. It is what the XP follows.
export function practiceQuality({ mistakes, pieceHints, revealedMoves }: PracticeAttempt): number {
  const penalty =
    mistakes * PRACTICE_PENALTY.mistake +
    pieceHints * PRACTICE_PENALTY.pieceHint +
    revealedMoves * PRACTICE_PENALTY.revealedMove
  return Math.max(0, 5 - penalty)
}

// Up to this many student moves, one move is most of what the exercise asks.
export const SHORT_EXERCISE_MAX_MOVES = 2

// SM-2 quality (0–5) of a run: below 3 SM-2 treats the exercise as forgotten and brings it back
// tomorrow. In a short exercise a wrong move or the move shown is a miss, and the piece hint
// passes with the lowest grade, as on a card of the student's own mistake (GAME_MISTAKE_QUALITY);
// by the penalty points alone, a one-move card answered by the app would pass. Without the
// number of moves only the penalty points count.
export function reviewQuality(attempt: PracticeAttempt, studentMoves?: number): number {
  const quality = practiceQuality(attempt)
  if (!studentMoves || studentMoves > SHORT_EXERCISE_MAX_MOVES) return quality
  if (attempt.mistakes > 0 || attempt.revealedMoves > 0) return Math.min(quality, 1)
  return attempt.pieceHints > 0 ? 3 : quality
}

// XP of a new line: it follows the quality, so a run with slips still pays something and a
// perfect one pays a bonus on top. The most a single run can pay before the combo.
export function practiceXp(quality: number): number {
  return quality * 2 + (quality === 5 ? PERFECT_RUN_BONUS_XP : 0)
}

// A practice before the review is due (see schedulePractice) still pays, so extra training is
// worth doing, but only half: otherwise repeating an easy lesson would farm XP.
export function earlyPracticeXp(quality: number): number {
  return Math.floor(practiceXp(quality) / 2)
}

// Combo: every COMBO_STEP correct moves in a row pay 1 XP more, up to COMBO_BONUS_MAX_XP. The
// combo is reported by the client like the mistakes are, so the cap keeps a forged number from
// paying more than a few XP.
export const COMBO_STEP = 4
export const COMBO_BONUS_MAX_XP = 3

export function comboBonusXp(bestCombo: number | undefined): number {
  if (bestCombo === undefined || !Number.isFinite(bestCombo) || bestCombo <= 0) return 0
  return Math.min(COMBO_BONUS_MAX_XP, Math.floor(bestCombo / COMBO_STEP))
}

// What a run is, from the line's SM-2 state before it: never practised, still being learned or
// already known. The previous state is the evidence of how hard the line is for this student.
export type PracticeKind = 'new' | 'hardReview' | 'firmReview'

// A line is firm once SM-2 spaces it a week or more (past the 1- and 6-day learning steps). Only
// the interval counts, not the easiness: slipping on purpose lowers the easiness, and that must
// not turn a known line into a better-paid hard one. A real lapse (quality below 3) already
// brings the interval back to 1 day, which is what makes a line hard again.
export const FIRM_INTERVAL_DAYS = 7

export function practiceKind(previous: SM2State | null): PracticeKind {
  if (!previous) return 'new'
  return previous.interval >= FIRM_INTERVAL_DAYS ? 'firmReview' : 'hardReview'
}

// XP per quality point (0–5) of each kind of run.
export const XP_PER_QUALITY_POINT: Record<PracticeKind, number> = { new: 2, hardReview: 2, firmReview: 1 }

// Mistakes in a review that the student corrects without paying XP. Past this, guessing until the
// right move appears would pay a full review.
export const CORRECTED_MISTAKES_MAX = 2

export interface PracticeXpBreakdown {
  kind: PracticeKind
  base: number
  // Only a new line played without a slip.
  perfectBonus: number
  // Only a review: the points that up to CORRECTED_MISTAKES_MAX corrected mistakes took off.
  correctionBonus: number
  comboBonus: number
  // What the run pays: the sum, halved for an early practice (see earlyPracticeXp).
  total: number
}

export interface PracticeXpContext {
  kind: PracticeKind
  // The run came before the review was due (see isEarlyPractice).
  early: boolean
}

// The XP of a run, part by part, so the result screen can show where each point came from.
export function practiceXpBreakdown(attempt: PracticeAttempt, { kind, early }: PracticeXpContext): PracticeXpBreakdown {
  const quality = practiceQuality(attempt)
  const perPoint = XP_PER_QUALITY_POINT[kind]
  const base = quality * perPoint
  const perfectBonus = kind === 'new' && quality === 5 ? PERFECT_RUN_BONUS_XP : 0
  const forgiven = kind === 'new' ? 0 : Math.min(Math.max(0, attempt.mistakes), CORRECTED_MISTAKES_MAX)
  // The quality without the forgiven mistakes is at most 5, so a run with mistakes never pays
  // more than the same line played clean.
  const correctionBonus = (practiceQuality({ ...attempt, mistakes: attempt.mistakes - forgiven }) - quality) * perPoint
  const comboBonus = comboBonusXp(attempt.bestCombo)
  const sum = base + perfectBonus + correctionBonus + comboBonus
  return { kind, base, perfectBonus, correctionBonus, comboBonus, total: early ? Math.floor(sum / 2) : sum }
}
