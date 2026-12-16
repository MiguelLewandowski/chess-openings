import { describe, it, expect } from 'vitest'
import {
  MIN_STUDENT_MOVES_FOR_XP,
  SPARRING_DAILY_LIMIT,
  SPARRING_GAME_XP,
  SPARRING_REVIEW_XP,
  isFullGame,
  judgeSparringGame,
  judgeSparringReview,
} from '../SparringGame'

describe('judgeSparringGame', () => {
  it('should pay a finished game of enough moves the same, won, lost or drawn', () => {
    for (const ending of ['checkmate', 'stalemate', 'draw', 'resigned'] as const) {
      expect(judgeSparringGame({ ending, studentMoves: MIN_STUDENT_MOVES_FOR_XP, paidToday: 0 })).toEqual({
        counted: true,
        xp: SPARRING_GAME_XP,
      })
    }
  })

  it('should not pay a game that is still going on', () => {
    expect(judgeSparringGame({ ending: 'ongoing', studentMoves: 40, paidToday: 0 })).toEqual({ counted: false, xp: 0, reason: 'unfinished' })
  })

  it('should not pay a game too short to be practice (a quick resign or a fast mate)', () => {
    expect(judgeSparringGame({ ending: 'resigned', studentMoves: MIN_STUDENT_MOVES_FOR_XP - 1, paidToday: 0 })).toMatchObject({
      counted: false,
      reason: 'too-short',
    })
  })

  it('should stop paying once the daily limit of games is reached', () => {
    expect(judgeSparringGame({ ending: 'checkmate', studentMoves: 30, paidToday: SPARRING_DAILY_LIMIT })).toMatchObject({
      counted: false,
      reason: 'daily-limit',
    })
  })
})

describe('judgeSparringReview', () => {
  const finished = { ending: 'checkmate' as const, studentMoves: 3, reviewed: false }

  it('should pay the review of a finished game, even a short one: a quick loss is the one to look at', () => {
    expect(judgeSparringReview({ game: finished, paidToday: 0 })).toEqual({ counted: true, xp: SPARRING_REVIEW_XP })
  })

  it('should pay a review once per game', () => {
    expect(judgeSparringReview({ game: { ...finished, reviewed: true }, paidToday: 0 })).toMatchObject({ counted: false, reason: 'already-reviewed' })
  })

  it('should not pay the review of an unfinished game or one without a move of the student', () => {
    expect(judgeSparringReview({ game: { ...finished, ending: 'ongoing' }, paidToday: 0 })).toMatchObject({ reason: 'unfinished' })
    expect(judgeSparringReview({ game: { ...finished, studentMoves: 0 }, paidToday: 0 })).toMatchObject({ reason: 'too-short' })
  })

  it('should stop paying reviews past the daily limit', () => {
    expect(judgeSparringReview({ game: finished, paidToday: SPARRING_DAILY_LIMIT })).toMatchObject({ reason: 'daily-limit' })
  })
})

describe('isFullGame', () => {
  it('should count a game that ended after enough moves of the student, whatever the result', () => {
    expect(isFullGame({ ending: 'resigned', studentMoves: MIN_STUDENT_MOVES_FOR_XP })).toBe(true)
    expect(isFullGame({ ending: 'checkmate', studentMoves: MIN_STUDENT_MOVES_FOR_XP - 1 })).toBe(false)
    expect(isFullGame({ ending: 'ongoing', studentMoves: 50 })).toBe(false)
  })
})
