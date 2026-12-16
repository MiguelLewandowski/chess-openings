import { describe, it, expect } from 'vitest'
import { DEFAULT_DAILY_GOAL } from '../DailyGoal'
import {
  MAX_SPARRING_XP_PER_DAY,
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
      expect(judgeSparringGame({ ending, studentMoves: MIN_STUDENT_MOVES_FOR_XP, knownStart: true, paidToday: 0 })).toEqual({
        counted: true,
        xp: SPARRING_GAME_XP,
      })
    }
  })

  it('should not pay a game that is still going on', () => {
    expect(judgeSparringGame({ ending: 'ongoing', studentMoves: 40, knownStart: true, paidToday: 0 })).toEqual({ counted: false, xp: 0, reason: 'unfinished' })
  })

  it('should not pay a game too short to be practice (a quick resign or a fast mate)', () => {
    expect(judgeSparringGame({ ending: 'resigned', studentMoves: MIN_STUDENT_MOVES_FOR_XP - 1, knownStart: true, paidToday: 0 })).toMatchObject({
      counted: false,
      reason: 'too-short',
    })
  })

  it('should not pay a game that started from a position the student never studied', () => {
    expect(judgeSparringGame({ ending: 'checkmate', studentMoves: 30, knownStart: false, paidToday: 0 })).toMatchObject({
      counted: false,
      reason: 'unknown-start',
    })
  })

  it('should stop paying once the daily limit of games is reached', () => {
    expect(judgeSparringGame({ ending: 'checkmate', studentMoves: 30, knownStart: true, paidToday: SPARRING_DAILY_LIMIT })).toMatchObject({
      counted: false,
      reason: 'daily-limit',
    })
  })
})

describe('judgeSparringReview', () => {
  const full = { ending: 'checkmate' as const, studentMoves: MIN_STUDENT_MOVES_FOR_XP, reviewed: false }

  it('should pay the review of a full game', () => {
    expect(judgeSparringReview({ game: full, knownStart: true, paidToday: 0 })).toEqual({ counted: true, xp: SPARRING_REVIEW_XP })
  })

  it('should not pay the review of a short game: a quick resign and review would be cheap XP', () => {
    expect(judgeSparringReview({ game: { ...full, studentMoves: 3 }, knownStart: true, paidToday: 0 })).toMatchObject({ reason: 'too-short' })
  })

  it('should pay a review once per game', () => {
    expect(judgeSparringReview({ game: { ...full, reviewed: true }, knownStart: true, paidToday: 0 })).toMatchObject({
      counted: false,
      reason: 'already-reviewed',
    })
  })

  it('should not pay the review of an unfinished game or of a game from an unknown start', () => {
    expect(judgeSparringReview({ game: { ...full, ending: 'ongoing' }, knownStart: true, paidToday: 0 })).toMatchObject({ reason: 'unfinished' })
    expect(judgeSparringReview({ game: full, knownStart: false, paidToday: 0 })).toMatchObject({ reason: 'unknown-start' })
  })

  it('should stop paying reviews past the daily limit', () => {
    expect(judgeSparringReview({ game: full, knownStart: true, paidToday: SPARRING_DAILY_LIMIT })).toMatchObject({ reason: 'daily-limit' })
  })
})

describe('the daily cap of the games', () => {
  it('should never fill the default daily goal alone: playing counts, studying still has to happen', () => {
    expect(MAX_SPARRING_XP_PER_DAY).toBe(SPARRING_DAILY_LIMIT * (SPARRING_GAME_XP + SPARRING_REVIEW_XP))
    expect(MAX_SPARRING_XP_PER_DAY).toBeLessThan(DEFAULT_DAILY_GOAL)
  })
})

describe('isFullGame', () => {
  it('should count a game that ended after enough moves of the student, whatever the result', () => {
    expect(isFullGame({ ending: 'resigned', studentMoves: MIN_STUDENT_MOVES_FOR_XP })).toBe(true)
    expect(isFullGame({ ending: 'checkmate', studentMoves: MIN_STUDENT_MOVES_FOR_XP - 1 })).toBe(false)
    expect(isFullGame({ ending: 'ongoing', studentMoves: 50 })).toBe(false)
  })
})
