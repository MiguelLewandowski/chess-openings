import { describe, it, expect, vi } from 'vitest'
import { CompleteExercise } from '../CompleteExercise'
import type { IUserProgressRepository, StoredProgress } from '../../repositories/IUserProgressRepository'
import type { IUserRepository, UserStreak } from '../../repositories/IUserRepository'
import { DEFAULT_DAILY_GOAL } from '../../entities/DailyGoal'
import { COMBO_STEP, PERFECT_RUN_BONUS_XP, type PracticeAttempt } from '../../entities/PracticeScore'
import type { SM2Result } from '../../entities/UserProgress'

const perfect = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }
const oneSlip = { mistakes: 1, pieceHints: 0, revealedMoves: 0 }
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000)
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000)

interface RepoOptions {
  existing?: SM2Result | StoredProgress | null
  lastStudyDate?: Date | null
  user?: Partial<UserStreak>
}

const stored = (state: SM2Result | StoredProgress): StoredProgress => ({
  rank: 5,
  practicedAt: new Date(state.nextReview.getTime() - state.interval * 86_400_000),
  leftBookAt: null,
  ...state,
})

function makeRepos(options?: RepoOptions) {
  const progressRepo: IUserProgressRepository = {
    findByUserAndExercise: vi.fn().mockResolvedValue(options?.existing ? stored(options.existing) : null),
    upsert: vi.fn().mockResolvedValue(undefined),
  }
  const userRepo: IUserRepository = {
    findStreak: vi.fn().mockResolvedValue({
      streak: 3,
      lastStudyDate: options?.lastStudyDate ?? null,
      bestStreak: 0,
      frozenDays: [],
      xp: 0,
      dailyXp: 0,
      dailyXpDate: null,
      dailyGoal: null,
      ...options?.user,
    }),
    saveDailyGoal: vi.fn().mockResolvedValue(undefined),
    updateProgress: vi.fn().mockResolvedValue(undefined),
  }
  return { progressRepo, userRepo }
}

describe('CompleteExercise', () => {
  it('should return sm2Result and newStreak without writing', async () => {
    const { progressRepo, userRepo } = makeRepos()
    const useCase = new CompleteExercise(progressRepo, userRepo)

    const result = await useCase.execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: perfect })

    expect(result).toHaveProperty('sm2Result')
    expect(result).toHaveProperty('newStreak')
    expect(progressRepo.upsert).not.toHaveBeenCalled()
    expect(userRepo.updateProgress).not.toHaveBeenCalled()
  })

  it('should apply default SM2 state when no previous progress exists', async () => {
    const { progressRepo, userRepo } = makeRepos({ existing: null })
    const useCase = new CompleteExercise(progressRepo, userRepo)

    const { sm2Result } = await useCase.execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: perfect })

    expect(sm2Result).toMatchObject({ repetitions: 1, interval: 1 })
  })

  it('should carry over existing SM2 state when progress already exists', async () => {
    const existing: SM2Result = { easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview: daysAgo(1) }
    const { progressRepo, userRepo } = makeRepos({ existing })
    const useCase = new CompleteExercise(progressRepo, userRepo)

    const { sm2Result } = await useCase.execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: perfect })

    expect(sm2Result).toMatchObject({ repetitions: 3, interval: 15 })
  })

  it('should reset streak to 1 when user has no previous study date', async () => {
    const { progressRepo, userRepo } = makeRepos({ lastStudyDate: null })
    const useCase = new CompleteExercise(progressRepo, userRepo)

    const { newStreak } = await useCase.execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: perfect })

    expect(newStreak).toBe(1)
  })

  it('should increment streak when last study was yesterday', async () => {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const { progressRepo, userRepo } = makeRepos({ lastStudyDate: yesterday })
    // override streak to 3 so we can verify increment
    const useCase = new CompleteExercise(progressRepo, userRepo)

    const { newStreak } = await useCase.execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: perfect })

    expect(newStreak).toBe(4)
  })

  it('should score the attempt and fail the line when the student needed too much help', async () => {
    const { progressRepo, userRepo } = makeRepos({ existing: { easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview: daysAgo(1) } })
    const useCase = new CompleteExercise(progressRepo, userRepo)

    const result = await useCase.execute({
      userId: 'user-1',
      exerciseId: 'ex-1',
      attempt: { mistakes: 1, pieceHints: 0, revealedMoves: 2 },
    })

    expect(result.quality).toBe(0)
    // Two revealed moves leave nothing; the one corrected mistake still counts as learning.
    expect(result.xpBreakdown).toMatchObject({ base: 0, correctionBonus: 2, total: 2 })
    expect(result.sm2Result).toMatchObject({ repetitions: 0, interval: 1 })
  })

  it('should bring a one-move card back tomorrow when its move was shown, at the same XP', async () => {
    const attempt = { mistakes: 0, pieceHints: 0, revealedMoves: 1 }
    const run = (studentMoves: number) => {
      const { progressRepo, userRepo } = makeRepos()
      return new CompleteExercise(progressRepo, userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt, studentMoves })
    }
    const [card, line] = [await run(1), await run(6)]

    expect(card.quality).toBe(1)
    expect(card.sm2Result).toMatchObject({ repetitions: 0, interval: 1 })
    expect(line.quality).toBe(3)
    expect(line.sm2Result.repetitions).toBe(1)
    expect(card.xpEarned).toBe(line.xpEarned)
  })

  it('should pay the perfect-run XP for a clean attempt', async () => {
    const { progressRepo, userRepo } = makeRepos()
    const useCase = new CompleteExercise(progressRepo, userRepo)

    const { quality, xpEarned } = await useCase.execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: perfect })

    expect(quality).toBe(5)
    expect(xpEarned).toBe(15)
  })

  // The audit case: the same lesson twice on the same day with one slip each time. The first
  // run says "tomorrow"; the second must not turn that into "in 6 days".
  it('should keep the review date when the lesson is redone before it is due', async () => {
    // In the morning the review is due at midnight; from 16h on, eight hours after the last practice.
    const now = new Date('2026-12-24T12:00:00Z')
    const fresh = makeRepos()
    const first = await new CompleteExercise(fresh.progressRepo, fresh.userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: oneSlip }, now)
    const { progressRepo, userRepo } = makeRepos({ existing: first.sm2Result })

    const second = await new CompleteExercise(progressRepo, userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: oneSlip }, now)

    expect(first.sm2Result.interval).toBe(1)
    expect(second.sm2Result).toEqual(first.sm2Result)
    expect(second.earlyPractice).toBe(true)
    // A hard review (interval of 1 day) whose slip was corrected: 10 XP, halved for being early.
    expect(second.xpEarned).toBe(5)
  })

  it('should pay full XP and advance the interval on a due review', async () => {
    const { progressRepo, userRepo } = makeRepos({ existing: { easinessFactor: 2.5, interval: 1, repetitions: 1, nextReview: daysAgo(0.5) } })

    const result = await new CompleteExercise(progressRepo, userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: oneSlip })

    expect(result.earlyPractice).toBe(false)
    expect(result.xpBreakdown).toMatchObject({ kind: 'hardReview', base: 8, correctionBonus: 2 })
    expect(result.xpEarned).toBe(10)
    expect(result.sm2Result).toMatchObject({ repetitions: 2, interval: 6 })
  })

  it('should bring an early practice that failed back tomorrow', async () => {
    const existing: SM2Result = { easinessFactor: 2.5, interval: 15, repetitions: 3, nextReview: inDays(10) }
    const { progressRepo, userRepo } = makeRepos({ existing })

    const { sm2Result } = await new CompleteExercise(progressRepo, userRepo).execute({
      userId: 'user-1',
      exerciseId: 'ex-1',
      attempt: { mistakes: 3, pieceHints: 0, revealedMoves: 0 },
    })

    expect(sm2Result).toMatchObject({ repetitions: 0, interval: 1 })
    expect(sm2Result.nextReview.getTime()).toBeLessThan(existing.nextReview.getTime())
  })

  describe('celebration', () => {
    const run = (options?: RepoOptions, attempt: PracticeAttempt = perfect) => {
      const { progressRepo, userRepo } = makeRepos(options)
      return new CompleteExercise(progressRepo, userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt })
    }

    it('should pay the combo bonus on top and itemise the XP', async () => {
      const result = await run(undefined, { ...perfect, bestCombo: COMBO_STEP })

      expect(result.xpEarned).toBe(10 + PERFECT_RUN_BONUS_XP + 1)
      expect(result.xpBreakdown).toEqual({ kind: 'new', base: 10, perfectBonus: PERFECT_RUN_BONUS_XP, correctionBonus: 0, comboBonus: 1, total: result.xpEarned })
    })

    it('should pay little for a perfect review of a line the student has mastered', async () => {
      const result = await run({ existing: { easinessFactor: 2.7, interval: 30, repetitions: 4, nextReview: daysAgo(0) } })

      expect(result.xpBreakdown).toMatchObject({ kind: 'firmReview', total: 5 })
      expect(result.sm2Result.interval).toBe(Math.round(30 * 2.7))
    })

    // The farm found by the "Do zero aos 1000" study: two easy reviews used to pay 30 XP and beat
    // the default goal of 20 on their own.
    it('should not reach the default goal with two perfect reviews of mastered lines', async () => {
      const mastered: SM2Result = { easinessFactor: 2.6, interval: 21, repetitions: 4, nextReview: daysAgo(0) }
      const first = await run({ existing: mastered }, { ...perfect, bestCombo: 12 })
      const second = await run({ existing: mastered, user: { dailyXp: first.dailyXp, dailyXpDate: first.dailyXpDate } }, { ...perfect, bestCombo: 12 })

      expect(second.dailyXp).toBe(16)
      expect(second.dailyGoal).toMatchObject({ goal: DEFAULT_DAILY_GOAL, reached: false })
    })

    it('should add the run to the XP of the day and tell when it crossed the goal', async () => {
      const result = await run({ user: { dailyXp: 10, dailyXpDate: new Date(), dailyGoal: 20 } })

      expect(result.dailyXp).toBe(25)
      expect(result.dailyGoal).toEqual({ xp: 25, goal: 20, ratio: 1, reached: true, reachedNow: true })
    })

    it('should use the default goal while the student has not chosen one', async () => {
      const result = await run()

      expect(result.dailyGoal.goal).toBe(DEFAULT_DAILY_GOAL)
    })

    it('should report the level before and after, so the screen can show a level-up', async () => {
      const result = await run({ user: { xp: 95 } })

      expect(result.levelBefore.level).toBe(1)
      expect(result.levelAfter.level).toBe(2)
      expect(result.levelAfter.xpIntoLevel).toBe(10)
    })

    it('should keep the run after a day off', async () => {
      const now = new Date('2026-12-17T15:00:00Z')
      const { progressRepo, userRepo } = makeRepos({ lastStudyDate: new Date('2026-12-15T15:00:00Z'), user: { streak: 5, bestStreak: 5 } })
      const result = await new CompleteExercise(progressRepo, userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: perfect }, now)

      expect(result.newStreak).toBe(6)
      expect(result.streak).toEqual({ streak: 6, best: 6, restDays: ['2026-12-16'], newRestDays: ['2026-12-16'] })
    })
  })

  describe('pawn', () => {
    const now = new Date('2026-12-24T15:00:00Z')
    const run = (existing: StoredProgress | null, attempt: PracticeAttempt = perfect, hasPawn = true) => {
      const { progressRepo, userRepo } = makeRepos({ existing })
      return new CompleteExercise(progressRepo, userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt, hasPawn }, now)
    }

    it('should take the pawn out of home on the first run', async () => {
      expect((await run(null)).pawn).toEqual({ from: 2, to: 5, daysAway: null })
      expect((await run(null, { ...perfect, revealedMoves: 1 })).pawn).toEqual({ from: 2, to: 4, daysAway: null })
    })

    it('should walk one square on a remembered review, by the interval that went by', async () => {
      const existing: StoredProgress = { easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview: new Date('2026-12-24T03:00:00Z'), practicedAt: new Date('2026-12-18T15:00:00Z'), leftBookAt: null, rank: 6 }
      const result = await run(existing)

      expect(result.pawn).toEqual({ from: 6, to: 7, daysAway: 6 })
      // The schedule carries no square: the caller stores the two apart.
      expect(result.sm2Result).not.toHaveProperty('rank')
      expect(result.sm2Result).not.toHaveProperty('practicedAt')
      expect(result.sm2Result).not.toHaveProperty('leftBookAt')
    })

    it('should count the days that went by when a game brought the line back', async () => {
      const seventh: StoredProgress = { easinessFactor: 2.5, interval: 30, repetitions: 4, nextReview: new Date('2026-12-24T03:00:00Z'), practicedAt: new Date('2026-12-23T15:00:00Z'), leftBookAt: new Date('2026-12-23T18:00:00Z'), rank: 7 }

      const dayAfter = await run(seventh)
      expect(dayAfter.pawn).toEqual({ from: 7, to: 7, daysAway: 1 })
      expect(dayAfter.sm2Result.interval).toBe(3)

      const twoWeeks = await run({ ...seventh, practicedAt: new Date('2026-12-10T15:00:00Z') })
      expect(twoWeeks.pawn).toEqual({ from: 7, to: 8, daysAway: 14 })
      expect(twoWeeks.sm2Result.interval).toBe(35)
    })

    it('should cost nothing to have redone the line five days before its day', async () => {
      const trained: StoredProgress = { easinessFactor: 2.5, interval: 16, repetitions: 3, nextReview: new Date('2026-12-24T03:00:00Z'), practicedAt: new Date('2026-12-19T15:00:00Z'), leftBookAt: null, rank: 7 }

      const result = await run(trained)

      expect(result.pawn).toEqual({ from: 7, to: 8, daysAway: 16 })
      expect(result.sm2Result.interval).toBe(40)
    })

    it('should give a late review the interval that was set and no more', async () => {
      const late: StoredProgress = { easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview: new Date('2026-12-04T03:00:00Z'), practicedAt: new Date('2026-11-28T15:00:00Z'), leftBookAt: null, rank: 7 }

      const result = await run(late)

      expect(result.pawn).toEqual({ from: 7, to: 7, daysAway: 6 })
      expect(result.sm2Result.interval).toBe(15)
    })

    it('should take a line that changed for a new one and leave the pawn where the old one took it', async () => {
      const firm: StoredProgress = { easinessFactor: 2.1, interval: 40, repetitions: 5, nextReview: new Date('2026-12-24T03:00:00Z'), practicedAt: new Date('2026-11-14T15:00:00Z'), leftBookAt: null, rank: 7 }
      const notDue = { ...firm, nextReview: new Date('2027-01-20T03:00:00Z') }

      for (const existing of [firm, notDue]) {
        const { progressRepo, userRepo } = makeRepos({ existing })
        const result = await new CompleteExercise(progressRepo, userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: perfect, hasPawn: true, lineChanged: true }, now)

        expect(result.pawn).toEqual({ from: 7, to: 7, daysAway: null })
        expect(result.sm2Result).toMatchObject({ interval: 1, repetitions: 1 })
        expect(result.earlyPractice).toBe(false)
      }
    })

    it('should have no pawn for what is not the line of a lesson', async () => {
      expect((await run(null, perfect, false)).pawn).toBeNull()
    })
  })
})
