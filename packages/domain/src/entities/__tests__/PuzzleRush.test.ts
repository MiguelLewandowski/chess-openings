import { describe, it, expect } from 'vitest'
import { RUSH_MAX_SCORE, isValidRushScore, rushLadder, rushXp } from '../PuzzleRush'

describe('rushLadder', () => {
  it('should start below the student rating and climb puzzle by puzzle', () => {
    const ladder = rushLadder(1000, 30)
    expect(ladder).toHaveLength(30)
    expect(ladder[0]).toBeLessThan(1000)
    for (let i = 1; i < ladder.length; i++) expect(ladder[i]).toBeGreaterThan(ladder[i - 1])
  })

  it('should never start below the easiest puzzles of the database', () => {
    expect(rushLadder(150, 5)[0]).toBeGreaterThanOrEqual(400)
  })
})

describe('rushXp', () => {
  it('should pay 1 XP every 2 puzzles, up to 10', () => {
    expect(rushXp(0)).toBe(0)
    expect(rushXp(5)).toBe(2)
    expect(rushXp(60)).toBe(10)
  })
})

describe('isValidRushScore', () => {
  it('should refuse a negative, fractional or impossible score', () => {
    expect(isValidRushScore(12)).toBe(true)
    expect(isValidRushScore(-1)).toBe(false)
    expect(isValidRushScore(2.5)).toBe(false)
    expect(isValidRushScore(RUSH_MAX_SCORE + 1)).toBe(false)
  })
})
