import { describe, it, expect } from 'vitest'
import { DEFAULT_DAILY_GOAL } from '../DailyGoal'
import { ODDS_STARTS } from '../GameStart'
import {
  MAX_SPARRING_XP_PER_DAY,
  MIN_STUDENT_MOVES_BEFORE_RESIGN,
  MIN_STUDENT_MOVES_FOR_XP,
  SPARRING_DAILY_LIMIT,
  SPARRING_GAME_XP,
  SPARRING_REVIEW_XP,
  earnsGameMark,
  isFullGame,
  judgeSparringGame,
  judgeSparringReview,
  sparringOutcome,
} from '../SparringGame'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
// The bot had the last word: an even number of half-moves from the start.
const lost = { startFen: START, moveCount: 40, player: 'white', ending: 'checkmate' as const, studentMoves: 20 }
// Scholar's mate, in four moves of the student.
const quickMate = { ...lost, moveCount: 7, studentMoves: 4 }

describe('judgeSparringGame', () => {
  it('should pay a finished game of enough moves the same, won, lost or drawn', () => {
    for (const ending of ['checkmate', 'stalemate', 'draw', 'resigned'] as const) {
      expect(judgeSparringGame({ game: { ...lost, ending, studentMoves: MIN_STUDENT_MOVES_FOR_XP }, knownStart: true, paidToday: 0 })).toEqual({
        counted: true,
        xp: SPARRING_GAME_XP,
      })
    }
  })

  it('should not pay a game that is still going on', () => {
    expect(judgeSparringGame({ game: { ...lost, ending: 'ongoing', studentMoves: 40 }, knownStart: true, paidToday: 0 })).toEqual({ counted: false, xp: 0, reason: 'unfinished' })
  })

  it('should not pay a game too short to be practice (a quick resign or a fast mate)', () => {
    expect(judgeSparringGame({ game: { ...lost, ending: 'resigned', studentMoves: MIN_STUDENT_MOVES_FOR_XP - 1 }, knownStart: true, paidToday: 0 })).toMatchObject({
      counted: false,
      reason: 'too-short',
    })
  })

  it('should not pay a game that started from a position the student never studied', () => {
    expect(judgeSparringGame({ game: { ...lost, ending: 'checkmate', studentMoves: 30 }, knownStart: false, paidToday: 0 })).toMatchObject({
      counted: false,
      reason: 'unknown-start',
    })
  })

  it('should pay a mate the student gave in any number of moves, and not one received', () => {
    expect(judgeSparringGame({ game: quickMate, knownStart: true, paidToday: 0 })).toEqual({ counted: true, xp: SPARRING_GAME_XP })
    expect(judgeSparringGame({ game: { ...quickMate, moveCount: 8 }, knownStart: true, paidToday: 0 })).toMatchObject({ reason: 'too-short' })
  })

  it('should stop paying once the daily limit of games is reached', () => {
    expect(judgeSparringGame({ game: { ...lost, ending: 'checkmate', studentMoves: 30 }, knownStart: true, paidToday: SPARRING_DAILY_LIMIT })).toMatchObject({
      counted: false,
      reason: 'daily-limit',
    })
  })
})

describe('judgeSparringReview', () => {
  const full = { ...lost, studentMoves: MIN_STUDENT_MOVES_FOR_XP, reviewed: false }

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
    expect(isFullGame({ ...lost, ending: 'resigned', studentMoves: MIN_STUDENT_MOVES_FOR_XP })).toBe(true)
    expect(isFullGame({ ...lost, ending: 'checkmate', studentMoves: MIN_STUDENT_MOVES_FOR_XP - 1 })).toBe(false)
    expect(isFullGame({ ...lost, ending: 'ongoing', studentMoves: 50 })).toBe(false)
  })

  it('should count a mate the student gave from a start the server knows, in any number of moves', () => {
    expect(isFullGame(quickMate)).toBe(true)
    expect(isFullGame({ ...quickMate, startFen: ODDS_STARTS.firstWin })).toBe(true)
    // "Play from here" on a lesson may begin one move from mate.
    expect(isFullGame({ ...quickMate, startFen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', moveCount: 1, studentMoves: 1 })).toBe(false)
  })
})

describe('earnsGameMark', () => {
  it('should mark a quick mate of the student', () => {
    expect(earnsGameMark(quickMate)).toBe(true)
  })

  it('should not mark a game given up early, while a short loss on the board still counts', () => {
    expect(earnsGameMark({ ...lost, ending: 'resigned', studentMoves: MIN_STUDENT_MOVES_BEFORE_RESIGN - 1 })).toBe(false)
    expect(earnsGameMark({ ...lost, ending: 'resigned', studentMoves: MIN_STUDENT_MOVES_BEFORE_RESIGN })).toBe(true)
    expect(earnsGameMark({ ...lost, ending: 'checkmate', studentMoves: MIN_STUDENT_MOVES_FOR_XP })).toBe(true)
    expect(earnsGameMark({ ...lost, ending: 'checkmate', studentMoves: MIN_STUDENT_MOVES_FOR_XP - 1 })).toBe(false)
    expect(earnsGameMark({ ...lost, ending: 'ongoing', studentMoves: 50 })).toBe(false)
  })
})

describe('sparringOutcome', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  const blackToMove = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

  it('gives the win to whoever made the mating move', () => {
    // Scholar's mate: 7 plies from the start, White moves last.
    const moves = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']
    expect(sparringOutcome({ startFen: start, moveCount: moves.length, ending: 'checkmate', player: 'white' })).toBe('win')
    expect(sparringOutcome({ startFen: start, moveCount: moves.length, ending: 'checkmate', player: 'black' })).toBe('loss')
  })

  it('reads the side to move from the start position', () => {
    expect(sparringOutcome({ startFen: blackToMove, moveCount: 1, ending: 'checkmate', player: 'black' })).toBe('win')
  })

  it('counts a resign as the student losing, and stalemate or draw as a draw', () => {
    expect(sparringOutcome({ startFen: start, moveCount: 1, ending: 'resigned', player: 'white' })).toBe('loss')
    expect(sparringOutcome({ startFen: start, moveCount: 0, ending: 'stalemate', player: 'white' })).toBe('draw')
    expect(sparringOutcome({ startFen: start, moveCount: 0, ending: 'draw', player: 'black' })).toBe('draw')
    expect(sparringOutcome({ startFen: start, moveCount: 0, ending: 'ongoing', player: 'black' })).toBeNull()
  })
})
