import { schedulePractice } from '../entities/UserProgress'
import type { SM2Result } from '../entities/UserProgress'
import { practiceKind, practiceQuality, practiceXpBreakdown, type PracticeAttempt, type PracticeXpBreakdown } from '../entities/PracticeScore'
import { addDailyXp, dailyGoalProgress, effectiveDailyGoal, xpEarnedToday, type DailyGoalProgress } from '../entities/DailyGoal'
import { advanceStreak, type StreakAdvance } from '../entities/Streak'
import { levelFromXp, type LevelProgress } from '../entities/Level'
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
  xpBreakdown: PracticeXpBreakdown
  sm2Result: SM2Result
  newStreak: number
  // The streak in full: freezes held after this run, spent to cover missed days, earned by it.
  streak: StreakAdvance
  // The practice came before the review was due: half XP and the schedule only shortens.
  earlyPractice: boolean
  // XP of the day after this run, and the day it belongs to (to persist).
  dailyXp: number
  dailyXpDate: Date
  dailyGoal: DailyGoalProgress
  levelBefore: LevelProgress
  levelAfter: LevelProgress
}

export class CompleteExercise {
  constructor(
    private readonly progressRepo: IUserProgressRepository,
    private readonly userRepo: IUserRepository
  ) {}

  // Returns computed values only — the caller is responsible for persisting them
  // atomically (e.g., inside a database transaction).
  async execute({ userId, exerciseId, attempt }: CompleteExerciseInput, now: Date = new Date()): Promise<CompleteExerciseResult> {
    const [existing, user] = await Promise.all([
      this.progressRepo.findByUserAndExercise(userId, exerciseId),
      this.userRepo.findStreak(userId),
    ])

    const quality = practiceQuality(attempt)
    const { sm2Result, early } = schedulePractice(existing, quality, now)
    // The kind comes from the state before this run: how hard the line was when it was asked.
    const xpBreakdown = practiceXpBreakdown(attempt, { kind: practiceKind(existing), early })
    const xpEarned = xpBreakdown.total

    const streak = advanceStreak(
      { lastStudyDate: user?.lastStudyDate ?? null, streak: user?.streak ?? 0, freezes: user?.streakFreezes ?? 0 },
      now,
    )
    const stored = { dailyXp: user?.dailyXp ?? 0, dailyXpDate: user?.dailyXpDate ?? null }
    const before = xpEarnedToday(stored, now)
    const { dailyXp, dailyXpDate } = addDailyXp(stored, xpEarned, now)
    const totalXp = user?.xp ?? 0

    return {
      quality,
      xpEarned,
      xpBreakdown,
      sm2Result,
      newStreak: streak.streak,
      streak,
      earlyPractice: early,
      dailyXp,
      dailyXpDate,
      dailyGoal: dailyGoalProgress(dailyXp, effectiveDailyGoal(user?.dailyGoal ?? null), before),
      levelBefore: levelFromXp(totalXp),
      levelAfter: levelFromXp(totalXp + xpEarned),
    }
  }
}
