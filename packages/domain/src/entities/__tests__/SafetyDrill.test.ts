import { describe, it, expect } from 'vitest'
import { exchangeGain, gradeSafetyAnswer, judgeSafetyTargets, safetyDrillXp, safetyKindFor, SAFETY_MAX_TARGETS } from '../SafetyDrill'
import { PUZZLE_SOLVED_XP } from '../PuzzleRating'

describe('exchangeGain', () => {
  it('should win the whole piece when nobody defends it', () => {
    expect(exchangeGain('n', ['q'])).toBe(3)
  })

  it('should win nothing when the piece is not attacked', () => {
    expect(exchangeGain('r', [])).toBe(0)
  })

  it('should not take a defended knight with the queen', () => {
    // Qxe5 Pxe5: the queen is lost for a knight, so the attacker does not take.
    expect(exchangeGain('n', ['q', 'p'])).toBe(0)
  })

  it('should win a defended rook with a pawn', () => {
    // pxd5 and whatever recaptures: 5 - 1.
    expect(exchangeGain('r', ['p', 'n'])).toBe(4)
  })

  it('should count a trade of equals as safe', () => {
    expect(exchangeGain('n', ['b', 'p'])).toBe(0)
  })

  it('should win a piece attacked twice and defended once', () => {
    // Nxe5 Nxe5 Rxe5: knight for knight, then the defender falls too.
    expect(exchangeGain('n', ['n', 'n', 'r'])).toBe(3)
  })

  it('should stop the recapture when it would lose more', () => {
    // Bxc6 Qxc6? would lose the queen to the rook: the defender stays put.
    expect(exchangeGain('n', ['b', 'q', 'r'])).toBe(3)
  })
})

describe('judgeSafetyTargets', () => {
  it('should accept one to three targets', () => {
    expect(judgeSafetyTargets(['e5'])).toBe('ok')
    expect(judgeSafetyTargets(['a1', 'b2', 'c3'])).toBe('ok')
  })

  it('should refuse a position with nothing in danger or too much', () => {
    expect(judgeSafetyTargets([])).toBe('empty')
    expect(judgeSafetyTargets(['a1', 'b2', 'c3', 'd4'].slice(0, SAFETY_MAX_TARGETS + 1))).toBe('crowded')
  })
})

describe('gradeSafetyAnswer', () => {
  it('should solve with exactly the pieces in danger, in any order', () => {
    expect(gradeSafetyAnswer(['e5', 'c3'], ['c3', 'e5'])).toEqual({ result: 'solved', missed: [], extra: [] })
  })

  it('should fail on a missed piece or a safe one tapped', () => {
    expect(gradeSafetyAnswer(['e5', 'c3'], ['e5', 'h1'])).toEqual({ result: 'failed', missed: ['c3'], extra: ['h1'] })
  })

  it('should count a square tapped twice once', () => {
    expect(gradeSafetyAnswer(['e5'], ['e5', 'e5']).result).toBe('solved')
  })
})

describe('safetyDrillXp', () => {
  it('should pay a solved card when due, like a puzzle', () => {
    expect(safetyDrillXp('solved', true)).toBe(PUZZLE_SOLVED_XP)
    expect(safetyDrillXp('failed', true)).toBe(0)
    expect(safetyDrillXp('solved', false)).toBe(0)
  })
})

describe('safetyKindFor', () => {
  it('should take turns among the three questions', () => {
    expect([0, 1, 2, 3].map(safetyKindFor)).toEqual(['win', 'protect', 'threat', 'win'])
  })
})
