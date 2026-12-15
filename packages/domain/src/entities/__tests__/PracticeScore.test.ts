import { describe, it, expect } from 'vitest'
import {
  COMBO_BONUS_MAX_XP,
  COMBO_STEP,
  PERFECT_RUN_BONUS_XP,
  comboBonusXp,
  earlyPracticeXp,
  practiceQuality,
  practiceXp,
  practiceXpBreakdown,
} from '../PracticeScore'

const attempt = (mistakes = 0, pieceHints = 0, revealedMoves = 0) => ({ mistakes, pieceHints, revealedMoves })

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

describe('practiceXpBreakdown', () => {
  it('should split a perfect run into base, perfect bonus and combo bonus', () => {
    expect(practiceXpBreakdown({ ...attempt(), bestCombo: COMBO_STEP }, false)).toEqual({
      base: 10,
      perfectBonus: PERFECT_RUN_BONUS_XP,
      comboBonus: 1,
      total: 10 + PERFECT_RUN_BONUS_XP + 1,
    })
  })

  it('should give no perfect bonus to a run with a slip, but keep its combo', () => {
    expect(practiceXpBreakdown({ ...attempt(1), bestCombo: COMBO_STEP }, false)).toEqual({
      base: 8,
      perfectBonus: 0,
      comboBonus: 1,
      total: 9,
    })
  })

  it('should halve the total of an early practice', () => {
    const { total } = practiceXpBreakdown({ ...attempt(), bestCombo: COMBO_STEP }, true)
    expect(total).toBe(Math.floor((10 + PERFECT_RUN_BONUS_XP + 1) / 2))
  })

  it('should match practiceXp when there is no combo', () => {
    expect(practiceXpBreakdown(attempt(), false).total).toBe(practiceXp(5))
    expect(practiceXpBreakdown(attempt(), true).total).toBe(earlyPracticeXp(5))
  })
})
