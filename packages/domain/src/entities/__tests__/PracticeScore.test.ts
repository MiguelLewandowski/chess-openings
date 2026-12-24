import { describe, it, expect } from 'vitest'
import {
  COMBO_BONUS_MAX_XP,
  COMBO_STEP,
  FIRM_INTERVAL_DAYS,
  PERFECT_RUN_BONUS_XP,
  comboBonusXp,
  earlyPracticeXp,
  practiceQuality,
  reviewQuality,
  practiceXp,
  practiceKind,
  practiceXpBreakdown,
} from '../PracticeScore'
import { DEFAULT_DAILY_GOAL } from '../DailyGoal'
import { schedulePractice, type SM2Result } from '../UserProgress'

const attempt = (mistakes = 0, pieceHints = 0, revealedMoves = 0) => ({ mistakes, pieceHints, revealedMoves })

describe('reviewQuality', () => {
  it('fails a one-move or two-move exercise on a wrong move or a shown move', () => {
    for (const moves of [1, 2]) {
      expect(reviewQuality(attempt(0, 0, 1), moves)).toBe(1)
      expect(reviewQuality(attempt(1), moves)).toBe(1)
      expect(reviewQuality(attempt(4, 2, 3), moves)).toBe(0)
    }
  })

  it('passes a short exercise with the lowest grade when only the piece was hinted', () => {
    expect(reviewQuality(attempt(0, 1), 1)).toBe(3)
    expect(reviewQuality(attempt(0, 2), 2)).toBe(3)
    expect(reviewQuality(attempt(), 1)).toBe(5)
  })

  it('leaves a line of three moves or more, or of unknown length, on the penalty points', () => {
    for (const run of [attempt(), attempt(1), attempt(0, 0, 1), attempt(3)]) {
      expect(reviewQuality(run, 3)).toBe(practiceQuality(run))
      expect(reviewQuality(run)).toBe(practiceQuality(run))
    }
  })
})

describe('practiceQuality', () => {
  it('should be 5 for a run with no mistakes and no hints', () => {
    expect(practiceQuality(attempt())).toBe(5)
  })

  it('should take one point per mistake and per piece hint', () => {
    expect(practiceQuality(attempt(1))).toBe(4)
    expect(practiceQuality(attempt(1, 1))).toBe(3)
  })

  it('should take two points per revealed move', () => {
    expect(practiceQuality(attempt(0, 0, 1))).toBe(3)
    expect(practiceQuality(attempt(0, 0, 2))).toBe(1)
  })

  it('should fail the line (below 3) after three mistakes', () => {
    expect(practiceQuality(attempt(3))).toBe(2)
  })

  it('should never go below 0', () => {
    expect(practiceQuality(attempt(4, 2, 3))).toBe(0)
  })
})

describe('practiceXp', () => {
  it('should pay the perfect-run bonus only at quality 5', () => {
    expect(practiceXp(5)).toBe(15)
    expect(practiceXp(4)).toBe(8)
  })

  it('should pay nothing at quality 0', () => {
    expect(practiceXp(0)).toBe(0)
  })
})

describe('earlyPracticeXp', () => {
  it('should pay half the XP, rounded down, for a practice before the review is due', () => {
    expect(earlyPracticeXp(5)).toBe(7)
    expect(earlyPracticeXp(4)).toBe(4)
    expect(earlyPracticeXp(0)).toBe(0)
  })
})

describe('comboBonusXp', () => {
  it('should pay nothing below the first combo step', () => {
    expect(comboBonusXp(0)).toBe(0)
    expect(comboBonusXp(COMBO_STEP - 1)).toBe(0)
  })

  it('should pay 1 XP per full combo step of correct moves in a row', () => {
    expect(comboBonusXp(COMBO_STEP)).toBe(1)
    expect(comboBonusXp(COMBO_STEP * 2 + 1)).toBe(2)
  })

  it('should cap the bonus, so a reported combo cannot farm XP', () => {
    expect(comboBonusXp(10_000)).toBe(COMBO_BONUS_MAX_XP)
  })

  it('should treat a missing or invalid combo as no combo', () => {
    expect(comboBonusXp(undefined)).toBe(0)
    expect(comboBonusXp(-3)).toBe(0)
    expect(comboBonusXp(Number.NaN)).toBe(0)
  })
})

describe('practiceKind', () => {
  it('should call a line never practised new', () => {
    expect(practiceKind(null)).toBe('new')
  })

  it('should call a review hard while the interval is short', () => {
    expect(practiceKind({ easinessFactor: 2.6, interval: 1, repetitions: 1 })).toBe('hardReview')
    expect(practiceKind({ easinessFactor: 2.6, interval: FIRM_INTERVAL_DAYS - 1, repetitions: 2 })).toBe('hardReview')
  })

  // Easiness is not looked at: slipping on purpose lowers it, and a low easiness must not turn a
  // known line into a better-paid hard one.
  it('should call a review firm from a week of interval, whatever the easiness', () => {
    expect(practiceKind({ easinessFactor: 2.5, interval: FIRM_INTERVAL_DAYS, repetitions: 3 })).toBe('firmReview')
    expect(practiceKind({ easinessFactor: 1.3, interval: 30, repetitions: 4 })).toBe('firmReview')
  })
})

describe('practiceXpBreakdown', () => {
  const newLine = { kind: 'new', early: false } as const
  const hard = { kind: 'hardReview', early: false } as const
  const firm = { kind: 'firmReview', early: false } as const

  describe('a new line pays the full value, as before', () => {
    it('should split a perfect run into base, perfect bonus and combo bonus', () => {
      expect(practiceXpBreakdown({ ...attempt(), bestCombo: COMBO_STEP }, newLine)).toEqual({
        kind: 'new',
        base: 10,
        perfectBonus: PERFECT_RUN_BONUS_XP,
        correctionBonus: 0,
        comboBonus: 1,
        total: 10 + PERFECT_RUN_BONUS_XP + 1,
      })
    })

    it('should give no perfect bonus to a run with a slip, but keep its combo', () => {
      expect(practiceXpBreakdown({ ...attempt(1), bestCombo: COMBO_STEP }, newLine)).toMatchObject({ base: 8, perfectBonus: 0, correctionBonus: 0, comboBonus: 1, total: 9 })
    })

    it('should match practiceXp when there is no combo', () => {
      for (const q of [0, 1, 2, 3, 4, 5]) {
        const run = attempt(5 - q)
        expect(practiceXpBreakdown(run, newLine).total).toBe(practiceXp(practiceQuality(run)))
      }
    })
  })

  describe('a review pays by how hard the line still is', () => {
    it('should pay 10 for a perfect review of a hard line, with no perfect bonus', () => {
      expect(practiceXpBreakdown(attempt(), hard)).toEqual({ kind: 'hardReview', base: 10, perfectBonus: 0, correctionBonus: 0, comboBonus: 0, total: 10 })
    })

    it('should pay 5 for a perfect review of a firm line', () => {
      expect(practiceXpBreakdown(attempt(), firm)).toEqual({ kind: 'firmReview', base: 5, perfectBonus: 0, correctionBonus: 0, comboBonus: 0, total: 5 })
    })

    it('should keep the combo bonus, capped, on a review', () => {
      expect(practiceXpBreakdown({ ...attempt(), bestCombo: 10_000 }, firm).total).toBe(5 + COMBO_BONUS_MAX_XP)
    })
  })

  describe('a mistake corrected in a review is learning, not a loss', () => {
    it('should give back what up to two corrected mistakes took from a hard review', () => {
      expect(practiceXpBreakdown(attempt(1), hard)).toMatchObject({ base: 8, correctionBonus: 2, total: 10 })
      expect(practiceXpBreakdown(attempt(2), hard)).toMatchObject({ base: 6, correctionBonus: 4, total: 10 })
    })

    it('should pay more for a corrected mistake than the old rule did, and never more than a perfect review', () => {
      const corrected = practiceXpBreakdown(attempt(1), hard).total
      expect(corrected).toBeGreaterThan(practiceXp(4))
      expect(corrected).toBeLessThanOrEqual(practiceXpBreakdown(attempt(), hard).total)
      expect(practiceXpBreakdown(attempt(1), firm).total).toBe(practiceXpBreakdown(attempt(), firm).total)
    })

    it('should forgive at most two mistakes, so guessing until right does not pay a full review', () => {
      expect(practiceXpBreakdown(attempt(3), hard)).toMatchObject({ base: 4, correctionBonus: 4, total: 8 })
      expect(practiceXpBreakdown(attempt(4), hard)).toMatchObject({ base: 2, correctionBonus: 4, total: 6 })
      // Quality stops at 0: of six mistakes, the two forgiven only lift it from 0 to 1.
      expect(practiceXpBreakdown(attempt(6), hard)).toMatchObject({ base: 0, correctionBonus: 2, total: 2 })
    })

    it('should not treat a hint or a revealed move as a corrected mistake', () => {
      expect(practiceXpBreakdown(attempt(0, 1), hard)).toMatchObject({ base: 8, correctionBonus: 0, total: 8 })
      expect(practiceXpBreakdown(attempt(0, 0, 1), hard)).toMatchObject({ base: 6, correctionBonus: 0, total: 6 })
    })

    it('should not forgive mistakes in a new line', () => {
      expect(practiceXpBreakdown(attempt(1), newLine)).toMatchObject({ correctionBonus: 0, total: 8 })
    })
  })

  it('should halve the total of an early practice', () => {
    expect(practiceXpBreakdown({ ...attempt(), bestCombo: COMBO_STEP }, { kind: 'hardReview', early: true }).total).toBe(Math.floor((10 + 1) / 2))
    expect(practiceXpBreakdown(attempt(), { kind: 'firmReview', early: true }).total).toBe(2)
  })

  // The farm the "Do zero aos 1000" study found: two easy reviews of mastered lines paid 30 XP
  // and beat the default goal of 20 by themselves.
  it('should not let two perfect reviews of firm lines reach the default daily goal, even with the best combo', () => {
    const easyReview = practiceXpBreakdown({ ...attempt(), bestCombo: 10_000 }, firm).total
    expect(2 * easyReview).toBeLessThan(DEFAULT_DAILY_GOAL)
  })

  it('should still let a few minutes of real study reach the default goal', () => {
    const newPerfect = practiceXpBreakdown(attempt(), newLine).total
    const hardWithSlip = practiceXpBreakdown(attempt(1), hard).total
    const firmPerfect = practiceXpBreakdown(attempt(), firm).total
    expect(2 * newPerfect).toBeGreaterThanOrEqual(DEFAULT_DAILY_GOAL)
    expect(2 * hardWithSlip).toBeGreaterThanOrEqual(DEFAULT_DAILY_GOAL)
    expect(newPerfect + firmPerfect).toBeGreaterThanOrEqual(DEFAULT_DAILY_GOAL)
  })
})

// The gaming found in review: slipping twice on purpose on every review used to drop the easiness
// below 2.5 for good, so the line paid as a hard review (10) forever instead of a firm one (5).
describe('slipping on purpose', () => {
  function reviewXp(start: SM2Result, mistakes: number, reviews: number): number {
    let card = start
    let total = 0
    for (let i = 0; i < reviews; i++) {
      const now = new Date(card.nextReview)
      const run = attempt(mistakes)
      total += practiceXpBreakdown(run, { kind: practiceKind(card), early: false }).total
      card = schedulePractice(card, practiceQuality(run), now).sm2Result
    }
    return total
  }

  const firmLine: SM2Result = { easinessFactor: 2.5, interval: 15, repetitions: 3, nextReview: new Date(2026, 0, 10, 12) }
  const youngLine: SM2Result = { easinessFactor: 2.5, interval: 1, repetitions: 1, nextReview: new Date(2026, 0, 10, 12) }

  it('should never pay more over four reviews with two mistakes each than over four clean ones', () => {
    for (const start of [firmLine, youngLine]) {
      expect(reviewXp(start, 2, 4)).toBeLessThanOrEqual(reviewXp(start, 0, 4))
    }
  })

  it('should never pay a run with forgiven mistakes more than the same line played clean', () => {
    for (const kind of ['hardReview', 'firmReview'] as const) {
      const clean = practiceXpBreakdown(attempt(), { kind, early: false }).total
      for (const mistakes of [1, 2, 3, 6]) {
        expect(practiceXpBreakdown(attempt(mistakes), { kind, early: false }).total).toBeLessThanOrEqual(clean)
      }
    }
  })
})
