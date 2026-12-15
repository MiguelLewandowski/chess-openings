// How a practice run went: what the student needed to get through the line.
export interface PracticeAttempt {
  // Moves played that were legal but not the line.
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

// SM-2 quality (0–5) of a practice run: 5 minus the penalty points. Below 3 SM-2 treats
// the line as forgotten and brings it back the next day.
export function practiceQuality({ mistakes, pieceHints, revealedMoves }: PracticeAttempt): number {
  const penalty =
    mistakes * PRACTICE_PENALTY.mistake +
    pieceHints * PRACTICE_PENALTY.pieceHint +
    revealedMoves * PRACTICE_PENALTY.revealedMove
  return Math.max(0, 5 - penalty)
}

// XP follows the quality, so a run with slips still pays something and a perfect one pays
// a bonus on top.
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

export interface PracticeXpBreakdown {
  base: number
  perfectBonus: number
  comboBonus: number
  // What the run pays: the sum, halved for an early practice (see earlyPracticeXp).
  total: number
}

// The XP of a run, part by part, so the result screen can show where each point came from.
export function practiceXpBreakdown(attempt: PracticeAttempt, early: boolean): PracticeXpBreakdown {
  const quality = practiceQuality(attempt)
  const perfectBonus = quality === 5 ? PERFECT_RUN_BONUS_XP : 0
  const base = practiceXp(quality) - perfectBonus
  const comboBonus = comboBonusXp(attempt.bestCombo)
  const sum = base + perfectBonus + comboBonus
  return { base, perfectBonus, comboBonus, total: early ? Math.floor(sum / 2) : sum }
}
