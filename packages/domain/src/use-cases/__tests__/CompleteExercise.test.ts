import { describe, it, expect, vi } from 'vitest'
import { CompleteExercise } from '../CompleteExercise'
import type { IUserProgressRepository } from '../../repositories/IUserProgressRepository'
import type { IUserRepository } from '../../repositories/IUserRepository'
import type { SM2Result } from '../../entities/UserProgress'

const perfect = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }
const oneSlip = { mistakes: 1, pieceHints: 0, revealedMoves: 0 }
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000)
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000)

function makeRepos(options?: { existing?: SM2Result | null; lastStudyDate?: Date | null }) {
  const progressRepo: IUserProgressRepository = {
    findByUserAndExercise: vi.fn().mockResolvedValue(options?.existing ?? null),
    upsert: vi.fn().mockResolvedValue(undefined),
  }
  const userRepo: IUserRepository = {
    findStreak: vi.fn().mockResolvedValue({
      streak: 3,
      lastStudyDate: options?.lastStudyDate ?? null,
    }),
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
    ;(userRepo.findStreak as ReturnType<typeof vi.fn>).mockResolvedValue({ streak: 3, lastStudyDate: yesterday })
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
    expect(result.xpEarned).toBe(0)
    expect(result.sm2Result).toMatchObject({ repetitions: 0, interval: 1 })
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
    const fresh = makeRepos()
    const first = await new CompleteExercise(fresh.progressRepo, fresh.userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: oneSlip })
    const { progressRepo, userRepo } = makeRepos({ existing: first.sm2Result })

    const second = await new CompleteExercise(progressRepo, userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: oneSlip })

    expect(first.sm2Result.interval).toBe(1)
    expect(second.sm2Result).toEqual(first.sm2Result)
    expect(second.earlyPractice).toBe(true)
    expect(second.xpEarned).toBe(4)
  })

  it('should pay full XP and advance the interval on a due review', async () => {
    const { progressRepo, userRepo } = makeRepos({ existing: { easinessFactor: 2.5, interval: 1, repetitions: 1, nextReview: daysAgo(0.5) } })

    const result = await new CompleteExercise(progressRepo, userRepo).execute({ userId: 'user-1', exerciseId: 'ex-1', attempt: oneSlip })

    expect(result.earlyPractice).toBe(false)
    expect(result.xpEarned).toBe(8)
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
})
