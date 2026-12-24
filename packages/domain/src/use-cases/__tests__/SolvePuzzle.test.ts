import { describe, it, expect, vi } from 'vitest'
import { PuzzleAnswerRefusedError, PuzzleNotFoundError, SolvePuzzle } from '../SolvePuzzle'
import { FinishPuzzleRush, InvalidRushScoreError, RushRunRefusedError } from '../FinishPuzzleRush'
import type { PuzzleXpEntry } from '../../entities/PuzzleLimits'
import { PUZZLE_DAILY_XP_CAP, RUSH_DAILY_XP_CAP } from '../../entities/PuzzleLimits'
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
  servedAt?: Date | null
  xpToday?: PuzzleXpEntry[]
  rushRun?: { startedAt: Date; served: number; finished: boolean } | null
}

function make({
  player = null,
  puzzleRating = 600,
  attempted = false,
  inARow = 0,
  user = {},
  servedAt = new Date(now.getTime() - 20_000),
  xpToday = [],
  rushRun = { startedAt: new Date(now.getTime() - 60_000), served: 40, finished: false },
}: Setup = {}) {
  const puzzleRepo: IPuzzleRepository = {
    findPuzzle: vi.fn().mockResolvedValue(puzzleRating === null ? null : { id: 'p1', rating: puzzleRating }),
    findPlayer: vi.fn().mockResolvedValue(player),
    hasAttempted: vi.fn().mockResolvedValue(attempted),
    solvedInARow: vi.fn().mockResolvedValue(inARow),
    servedAt: vi.fn().mockResolvedValue(servedAt),
    puzzleXpSince: vi.fn().mockResolvedValue(xpToday),
    findRushRun: vi.fn().mockResolvedValue(rushRun),
  }
  const userRepo: IUserRepository = {
    findStreak: vi.fn().mockResolvedValue({
      streak: 4,
      lastStudyDate: yesterday,
      bestStreak: 0,
      frozenDays: [],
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

  it('should refuse an answer to a puzzle the API never served', async () => {
    const { puzzleRepo, userRepo } = make({ servedAt: null })
    await expect(new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'p1', run: clean }, now)).rejects.toThrow(PuzzleAnswerRefusedError)
  })

  it('should refuse an answer sent right after the puzzle was served', async () => {
    const { puzzleRepo, userRepo } = make({ servedAt: new Date(now.getTime() - 500) })
    await expect(new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'p1', run: clean }, now)).rejects.toThrow(PuzzleAnswerRefusedError)
  })

  it('should stop paying once the day reached the puzzle XP cap, but still rate', async () => {
    const { puzzleRepo, userRepo } = make({ xpToday: [{ at: now, xp: PUZZLE_DAILY_XP_CAP - 1, rush: false }] })
    const r = await new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'p1', run: clean }, now)
    expect(r.xpEarned).toBe(1)
    expect(r.dailyCapReached).toBe(true)
    expect(r.rated).toBe(true)
  })

  it('should report the daily goal reached by this puzzle', async () => {
    const { puzzleRepo, userRepo } = make({ user: { dailyXp: 18, dailyXpDate: now } })
    const r = await new SolvePuzzle(puzzleRepo, userRepo).execute({ userId: 'u', puzzleId: 'p1', run: clean }, now)
    expect(r.dailyGoal.reachedNow).toBe(true)
  })
})

describe('FinishPuzzleRush', () => {
  const finish = (setup: Setup, score: number) => {
    const { puzzleRepo, userRepo } = make(setup)
    return new FinishPuzzleRush(puzzleRepo, userRepo).execute({ userId: 'u', runId: 'r1', score }, now)
  }

  it('should pay the run, keep the best score and advance the streak', async () => {
    const r = await finish({ player: { rating: 900, ratedAttempts: 10, rushBest: 8 } }, 12)
    expect(r).toMatchObject({ score: 12, best: 12, newBest: true, xpEarned: 6 })
    expect(r.streak.streak).toBe(5)
    expect(r.dailyXp).toBe(6)
  })

  it('should keep the old best on a weaker run', async () => {
    expect(await finish({ player: { rating: 900, ratedAttempts: 10, rushBest: 20 } }, 5)).toMatchObject({ best: 20, newBest: false })
  })

  it('should not touch the streak for an empty run', async () => {
    const r = await finish({}, 0)
    expect(r.streak.streak).toBe(4)
    expect(r.xpEarned).toBe(0)
  })

  it('should pay a second run of the day only what is left of the quick mode cap', async () => {
    const r = await finish({ xpToday: [{ at: now, xp: RUSH_DAILY_XP_CAP - 2, rush: true }] }, 20)
    expect(r.xpEarned).toBe(2)
  })

  it('should refuse an impossible score', async () => {
    await expect(finish({}, 500)).rejects.toThrow(InvalidRushScoreError)
  })

  it('should refuse a run the API never started, one already closed, a late one and more points than puzzles', async () => {
    await expect(finish({ rushRun: null }, 3)).rejects.toThrow(RushRunRefusedError)
    await expect(finish({ rushRun: { startedAt: now, served: 40, finished: true } }, 3)).rejects.toThrow(RushRunRefusedError)
    await expect(finish({ rushRun: { startedAt: new Date(now.getTime() - 10 * 60_000), served: 40, finished: false } }, 3)).rejects.toThrow(RushRunRefusedError)
    await expect(finish({ rushRun: { startedAt: now, served: 5, finished: false } }, 6)).rejects.toThrow(RushRunRefusedError)
  })
})
