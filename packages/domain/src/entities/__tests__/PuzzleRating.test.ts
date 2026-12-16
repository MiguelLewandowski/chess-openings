import { describe, it, expect } from 'vitest'
import {
  PUZZLE_START_RATING,
  PUZZLE_TARGET_SUCCESS,
  dailyPuzzleSeed,
  expectedPuzzleScore,
  puzzleComboBonus,
  puzzleK,
  puzzleResult,
  puzzleWindow,
  puzzleXp,
  ratePuzzle,
  targetPuzzleRating,
  puzzleBand,
  puzzleBands,
} from '../PuzzleRating'

const clean = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }

describe('puzzleResult', () => {
  it('should call a run with no mistake and no hint solved', () => {
    expect(puzzleResult(clean)).toBe('solved')
  })

  it('should call a run that needed the piece hint solved with a hint', () => {
    expect(puzzleResult({ ...clean, pieceHints: 1 })).toBe('solved-with-hint')
  })

  it('should call any wrong move a failure, as Lichess does', () => {
    expect(puzzleResult({ ...clean, mistakes: 1 })).toBe('failed')
  })

  it('should call a revealed move a failure', () => {
    expect(puzzleResult({ ...clean, revealedMoves: 1 })).toBe('failed')
  })
})

describe('expectedPuzzleScore', () => {
  it('should give an even chance at the same rating', () => {
    expect(expectedPuzzleScore(1000, 1000)).toBeCloseTo(0.5)
  })

  it('should give a better chance against an easier puzzle', () => {
    expect(expectedPuzzleScore(1000, 800)).toBeGreaterThan(0.7)
  })
})

describe('puzzleK', () => {
  it('should move a new student fast and settle as attempts pile up', () => {
    expect(puzzleK(0)).toBeGreaterThan(puzzleK(20))
    expect(puzzleK(20)).toBeGreaterThan(puzzleK(100))
  })
})

describe('ratePuzzle', () => {
  it('should raise the rating on a solved puzzle and lower it on a failed one', () => {
    const player = { rating: 1000, ratedAttempts: 50 }
    expect(ratePuzzle(player, 1000, 'solved').delta).toBeGreaterThan(0)
    expect(ratePuzzle(player, 1000, 'failed').delta).toBeLessThan(0)
  })

  it('should pay a solve with a hint less than a clean solve', () => {
    const player = { rating: 1000, ratedAttempts: 50 }
    expect(ratePuzzle(player, 900, 'solved-with-hint').delta).toBeLessThan(ratePuzzle(player, 900, 'solved').delta)
  })

  it('should move a new student more than a settled one for the same result', () => {
    const fresh = ratePuzzle({ rating: 800, ratedAttempts: 0 }, 800, 'solved').delta
    const settled = ratePuzzle({ rating: 800, ratedAttempts: 200 }, 800, 'solved').delta
    expect(fresh).toBeGreaterThan(settled)
  })

  it('should keep the rating inside the floor', () => {
    expect(ratePuzzle({ rating: 105, ratedAttempts: 0 }, 900, 'failed').rating).toBeGreaterThanOrEqual(100)
  })

  it('should return the new rating as the old one plus the delta', () => {
    const r = ratePuzzle({ rating: PUZZLE_START_RATING, ratedAttempts: 3 }, 700, 'solved')
    expect(r.rating).toBe(PUZZLE_START_RATING + r.delta)
  })
})

describe('targetPuzzleRating', () => {
  it('should aim at puzzles the student solves about 82% of the time', () => {
    const target = targetPuzzleRating(1000)
    expect(expectedPuzzleScore(1000, target)).toBeCloseTo(PUZZLE_TARGET_SUCCESS, 2)
    expect(target).toBeLessThan(1000)
  })
})

describe('puzzleWindow', () => {
  it('should center on the target and widen on request', () => {
    const narrow = puzzleWindow(1000)
    const wide = puzzleWindow(1000, 200)
    expect(narrow.min).toBeLessThan(narrow.target)
    expect(narrow.max).toBeGreaterThan(narrow.target)
    expect(wide.max - wide.min).toBeGreaterThan(narrow.max - narrow.min)
  })
})

describe('puzzleXp', () => {
  it('should pay a clean solve more than a solve with a hint, and nothing for a failure', () => {
    expect(puzzleXp('solved', 0.8, true)).toBeGreaterThan(puzzleXp('solved-with-hint', 0.8, true))
    expect(puzzleXp('solved-with-hint', 0.8, true)).toBeGreaterThan(0)
    expect(puzzleXp('failed', 0.8, true)).toBe(0)
  })

  it('should pay nothing for a puzzle far too easy for the student', () => {
    expect(puzzleXp('solved', 0.97, true)).toBe(0)
  })

  it('should pay nothing for a puzzle played again', () => {
    expect(puzzleXp('solved', 0.8, false)).toBe(0)
  })
})

describe('puzzleComboBonus', () => {
  it('should add 1 XP every 5 solves in a row, up to 2', () => {
    expect(puzzleComboBonus(4)).toBe(0)
    expect(puzzleComboBonus(5)).toBe(1)
    expect(puzzleComboBonus(10)).toBe(2)
    expect(puzzleComboBonus(40)).toBe(2)
  })
})

describe('dailyPuzzleSeed', () => {
  it('should be the same all through a Brasília day and change the next day', () => {
    const morning = dailyPuzzleSeed(new Date('2026-12-16T12:00:00Z'))
    const night = dailyPuzzleSeed(new Date('2026-12-17T02:00:00Z'))
    const next = dailyPuzzleSeed(new Date('2026-12-17T12:00:00Z'))
    expect(night).toBe(morning)
    expect(next).not.toBe(morning)
    expect(morning).toBeGreaterThanOrEqual(0)
    expect(morning).toBeLessThan(2 ** 31)
  })
})

describe('puzzleBand / puzzleBands', () => {
  it('should put each rating in a 50-point band', () => {
    expect(puzzleBand(400)).toBe(8)
    expect(puzzleBand(449)).toBe(8)
    expect(puzzleBand(450)).toBe(9)
  })

  it('should list every band a rating window touches, and nothing below zero', () => {
    expect(puzzleBands(437, 637)).toEqual([8, 9, 10, 11, 12])
    expect(puzzleBands(-200, 40)).toEqual([0])
  })
})
