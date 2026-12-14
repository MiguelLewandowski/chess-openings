import { calcStreak, schedulePractice } from '../entities/UserProgress'
import type { SM2Result } from '../entities/UserProgress'
import { earlyPracticeXp, practiceQuality, practiceXp, type PracticeAttempt } from '../entities/PracticeScore'
import type { IUserProgressRepository } from '../repositories/IUserProgressRepository'
import type { IUserRepository } from '../repositories/IUserRepository'

export interface CompleteExerciseInput {
  userId: string
  exerciseId: string
  attempt: PracticeAttempt
}

export interface CompleteExerciseResult {
  quality: number
  xpEarned: number
  sm2Result: SM2Result
  newStreak: number
  // The practice came before the review was due: half XP and the schedule only shortens.
  earlyPractice: boolean
}

export class CompleteExercise {
  constructor(
    private readonly progressRepo: IUserProgressRepository,
    private readonly userRepo: IUserRepository
  ) {}

  // Returns computed values only — the caller is responsible for persisting them
  // atomically (e.g., inside a database transaction).
  async execute({ userId, exerciseId, attempt }: CompleteExerciseInput): Promise<CompleteExerciseResult> {
    const [existing, user] = await Promise.all([
      this.progressRepo.findByUserAndExercise(userId, exerciseId),
      this.userRepo.findStreak(userId),
    ])

    const quality = practiceQuality(attempt)
    const { sm2Result, early } = schedulePractice(existing, quality)
    const newStreak = calcStreak(user?.lastStudyDate ?? null, user?.streak ?? 0)
    const xpEarned = early ? earlyPracticeXp(quality) : practiceXp(quality)

    return { quality, xpEarned, sm2Result, newStreak, earlyPractice: early }
  }
}
