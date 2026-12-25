import { describe, expect, it } from 'vitest'
import { firstPromotion, isOwnMate, puzzleStrength, strengthComparedAt, type FinishedGame, type PawnStep } from '../StudentMarks'

const day = (n: number) => new Date(Date.UTC(2026, 11, n, 15))
const step = (exerciseId: string, rank: number | null, n: number): PawnStep => ({ exerciseId, rank, at: day(n) })

describe('puzzleStrength', () => {
  it('says nothing before ten rated answers, but how many there are', () => {
    expect(puzzleStrength(null, null)).toEqual({ rating: null, ratedAttempts: 0, monthAgo: null })
    expect(puzzleStrength({ ratedAttempts: 9, rating: 1100 }, null)).toEqual({ rating: null, ratedAttempts: 9, monthAgo: null })
  })

  it('compares with 30 days ago only when that number already meant something', () => {
    const now = { ratedAttempts: 40, rating: 1034 }
    expect(puzzleStrength(now, { ratedAttempts: 12, rating: 960 })).toEqual({ rating: 1034, ratedAttempts: 40, monthAgo: 960 })
    expect(puzzleStrength(now, { ratedAttempts: 9, rating: 960 }).monthAgo).toBeNull()
    expect(puzzleStrength(now, null).monthAgo).toBeNull()
  })

  it('looks 30 days back', () => {
    expect(strengthComparedAt(new Date('2026-12-24T12:00:00Z')).toISOString()).toBe('2026-11-24T12:00:00.000Z')
  })
})

describe('firstPromotion', () => {
  it('is the oldest walk onto the last rank', () => {
    const steps = [step('a', 7, 1), step('b', 7, 2), step('b', 8, 16), step('a', 8, 17)]
    expect(firstPromotion(steps)).toEqual(step('b', 8, 16))
  })

  it('does not take a queen reviewed again for a new one', () => {
    expect(firstPromotion([step('a', 8, 1), step('a', 8, 20)])).toBeNull()
  })

  it('does not date a queen whose walk was not kept', () => {
    expect(firstPromotion([step('a', null, 1), step('a', 8, 20)])).toBeNull()
    expect(firstPromotion([step('a', null, 1), step('a', 8, 5), step('b', 7, 6), step('b', 8, 20)])).toEqual(step('b', 8, 20))
  })

  it('is null while no pawn arrived', () => {
    expect(firstPromotion([])).toBeNull()
    expect(firstPromotion([step('a', 5, 1), step('a', 6, 2)])).toBeNull()
  })
})

describe('isOwnMate', () => {
  const mate: FinishedGame = {
    startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    moveCount: 41,
    player: 'white',
    ending: 'checkmate',
    studentMoves: 21,
    hints: 0,
    undos: 0,
    evalShown: false,
  }

  it('is a mate the student gave without help', () => {
    expect(isOwnMate(mate)).toBe(true)
  })

  it('is a mate in any number of moves', () => {
    expect(isOwnMate({ ...mate, moveCount: 7, studentMoves: 4 })).toBe(true)
  })

  it('is not a mate received, a draw or one played with help', () => {
    expect(isOwnMate({ ...mate, moveCount: 42 })).toBe(false)
    expect(isOwnMate({ ...mate, ending: 'draw' })).toBe(false)
    expect(isOwnMate({ ...mate, moveCount: 8, studentMoves: 4 })).toBe(false)
    expect(isOwnMate({ ...mate, hints: 1 })).toBe(false)
    expect(isOwnMate({ ...mate, evalShown: true })).toBe(false)
  })
})
