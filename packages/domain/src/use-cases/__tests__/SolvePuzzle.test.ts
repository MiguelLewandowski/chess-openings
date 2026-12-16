import { describe, it, expect, vi } from 'vitest'
import { PuzzleNotFoundError, SolvePuzzle } from '../SolvePuzzle'
import { FinishPuzzleRush, InvalidRushScoreError } from '../FinishPuzzleRush'
import type { IPuzzleRepository, PuzzlePlayerRecord } from '../../repositories/IPuzzleRepository'
import type { IUserRepository, UserStreak } from '../../repositories/IUserRepository'
import { PUZZLE_START_RATING, PUZZLE_SOLVED_XP } from '../../entities/PuzzleRating'

const now = new Date('2026-12-16T15:00:00Z')
const yesterday = new Date('2026-12-15T15:00:00Z')
const clean = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }

interface Setup {
  player?: PuzzlePlayerRecord | null
  puzzleRating?: number | null
  attempted?: boolean
  inARow?: number
  user?: Partial<UserStreak>
}

function make({ player = null, puzzleRating = 600, attempted = false, inARow = 0, user = {} }: Setup = {}) {
  const puzzleRepo: IPuzzleRepository = {
    findPuzzle: vi.fn().mockResolvedValue(puzzleRating === null ? null : { id: 'p1', rating: puzzleRating }),
    findPlayer: vi.fn().mockResolvedValue(player),
    hasAttempted: vi.fn().mockResolvedValue(attempted),
    solvedInARow: vi.fn().mockResolvedValue(inARow),
  }
  const userRepo: IUserRepository = {
    findStreak: vi.fn().mockResolvedValue({
      streak: 4,
      lastStudyDate: yesterday,
      streakFreezes: 0,
      xp: 0,
      dailyXp: 0,
      dailyXpDate: null,
      dailyGoal: 20,
      ...user,
    }),
    updateProgress: vi.fn(),
    saveDailyGoal: vi.fn(),
  }
  return { puzzleRepo, userRepo }
}

describe('SolvePuzzle', () => {
  it('should start a new student at the start rating and raise it on a solve', async () => {
    const { puzzleRepo, userRepo } = make()
    const r = await new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'p1', run: clean }, now)

    expect(r.ratingBefore).toBe(PUZZLE_START_RATING)
    expect(r.ratingAfter).toBeGreaterThan(PUZZLE_START_RATING)
    expect(r.player).toEqual({ rating: r.ratingAfter, ratedAttempts: 1 })
    expect(r.rated).toBe(true)
  })

  it('should pay XP into the day, advance the streak and count the solve in the run', async () => {
    const { puzzleRepo, userRepo } = make({ inARow: 4 })
    const r = await new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'p1', run: clean }, now)

    expect(r.solvedInARow).toBe(5)
    expect(r.comboBonus).toBe(1)
    expect(r.xpEarned).toBe(PUZZLE_SOLVED_XP + 1)
    expect(r.dailyXp).toBe(r.xpEarned)
    expect(r.streak.streak).toBe(5)
  })

  it('should reset the run and pay nothing on a failure, but still count the day in the streak', async () => {
    const { puzzleRepo, userRepo } = make({ inARow: 7 })
    const r = await new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'p1', run: { ...clean, mistakes: 1 } }, now)

    expect(r.result).toBe('failed')
    expect(r.ratingAfter).toBeLessThan(r.ratingBefore)
    expect(r.solvedInARow).toBe(0)
    expect(r.xpEarned).toBe(0)
    expect(r.streak.streak).toBe(5)
  })

  it('should neither rate nor pay a puzzle played again', async () => {
    const player = { rating: 900, ratedAttempts: 30, rushBest: 0 }
    const { puzzleRepo, userRepo } = make({ player, attempted: true })
    const r = await new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'p1', run: clean }, now)

    expect(r.rated).toBe(false)
    expect(r.ratingAfter).toBe(900)
    expect(r.player.ratedAttempts).toBe(30)
    expect(r.xpEarned).toBe(0)
  })

  it('should pay nothing for a puzzle far below the student, though it still rates it', async () => {
    const player = { rating: 1500, ratedAttempts: 80, rushBest: 0 }
    const { puzzleRepo, userRepo } = make({ player, puzzleRating: 500 })
    const r = await new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'p1', run: clean }, now)

    expect(r.xpEarned).toBe(0)
    expect(r.rated).toBe(true)
  })

  it('should refuse a puzzle that does not exist', async () => {
    const { puzzleRepo, userRepo } = make({ puzzleRating: null })
    await expect(new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'x', run: clean }, now)).rejects.toThrow(PuzzleNotFoundError)
  })

  it('should report the daily goal reached by this puzzle', async () => {
    const { puzzleRepo, userRepo } = make({ user: { dailyXp: 18, dailyXpDate: now } })
    const r = await new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'p1', run: clean }, now)
    expect(r.dailyGoal.reachedNow).toBe(true)
  })
})

describe('FinishPuzzleRush', () => {
  it('should pay the run, keep the best score and advance the streak', async () => {
    const { puzzleRepo, userRepo } = make({ player: { rating: 900, ratedAttempts: 10, rushBest: 8 } })
    const r = await new FinishPuzzleRush(puzzleRepo, userRepo).execute({ userId: 'u', score: 12 }, now)

    expect(r).toMatchObject({ score: 12, best: 12, newBest: true, xpEarned: 6 })
    expect(r.streak.streak).toBe(5)
    expect(r.dailyXp).toBe(6)
  })

  it('should keep the old best on a weaker run', async () => {
    const { puzzleRepo, userRepo } = make({ player: { rating: 900, ratedAttempts: 10, rushBest: 20 } })
    const r = await new FinishPuzzleRush(puzzleRepo, userRepo).execute({ userId: 'u', score: 5 }, now)
    expect(r).toMatchObject({ best: 20, newBest: false })
  })

  it('should not touch the streak for an empty run', async () => {
    const { puzzleRepo, userRepo } = make()
    const r = await new FinishPuzzleRush(puzzleRepo, userRepo).execute({ userId: 'u', score: 0 }, now)
    expect(r.streak.streak).toBe(4)
    expect(r.xpEarned).toBe(0)
  })

  it('should refuse an impossible score', async () => {
    const { puzzleRepo, userRepo } = make()
    await expect(new FinishPuzzleRush(puzzleRepo, userRepo).execute({ userId: 'u', score: 500 }, now)).rejects.toThrow(InvalidRushScoreError)
  })
})
