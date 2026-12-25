import { countsAsReview, daysAway, schedulePractice } from '../entities/UserProgress'
import type { SM2Result } from '../entities/UserProgress'
import { practiceKind, reviewQuality, practiceXpBreakdown, type PracticeAttempt, type PracticeXpBreakdown } from '../entities/PracticeScore'
import { addDailyXp, dailyGoalProgress, effectiveDailyGoal, xpEarnedToday, type DailyGoalProgress } from '../entities/DailyGoal'
import { advanceStreak, streakStateOf, type StreakAdvance } from '../entities/Streak'
import { PAWN_HOME, walkPawn, type PawnRank } from '../entities/LessonPawn'
import { levelFromXp, type LevelProgress } from '../entities/Level'
import type { IUserProgressRepository } from '../repositories/IUserProgressRepository'
import type { IUserRepository } from '../repositories/IUserRepository'

export interface CompleteExerciseInput {
  userId: string
  exerciseId: string
  attempt: PracticeAttempt
  // Moves the student plays in this exercise, for the grade of a short one (see reviewQuality).
  // Left out for a tutorial: its grade schedules nothing.
  studentMoves?: number
  // The exercise is the line of an opening lesson: the one that has a pawn (see LessonPawn).
  hasPawn?: boolean
  // The line changed since the student last practised it (see lineChanged): they have just been shown
  // the new one.
  lineChanged?: boolean
}

export interface PawnWalk {
  from: PawnRank
  to: PawnRank
  // Days the line had been away; null when the run was not a review.
  daysAway: number | null
}

export interface CompleteExerciseResult {
  // The grade that schedules the next review; the XP follows its own (see practiceXpBreakdown).
  quality: number
  xpEarned: number
  xpBreakdown: PracticeXpBreakdown
  sm2Result: SM2Result
  // Null for a card, a theory or a tutorial.
  pawn: PawnWalk | null
  newStreak: number
  // The streak in full: the longest one and the days off taken since the last study day.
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
  async execute({ userId, exerciseId, attempt, studentMoves, hasPawn = false, lineChanged = false }: CompleteExerciseInput, now: Date = new Date()): Promise<CompleteExerciseResult> {
    const [progress, user] = await Promise.all([
      this.progressRepo.findByUserAndExercise(userId, exerciseId),
      this.userRepo.findStreak(userId),
    ])

    // A line that changed is a new one: it is scheduled like a first practice and says nothing of what
    // the student remembered, so the pawn stays where the old one took it.
    const known = lineChanged ? null : progress
    const quality = reviewQuality(attempt, studentMoves)
    const { sm2Result, early } = schedulePractice(known, quality, now)
    // The kind comes from the state before this run: how hard the line was when it was asked.
    const xpBreakdown = practiceXpBreakdown(attempt, { kind: practiceKind(known), early })
    const xpEarned = xpBreakdown.total

    const rank = progress?.rank ?? PAWN_HOME
    const pawn: PawnWalk | null = hasPawn
      ? {
          from: rank,
          to: walkPawn(rank, { quality, revealedMoves: attempt.revealedMoves, before: known }, now),
          daysAway: known && countsAsReview(known, now) ? daysAway(known, now) : null,
        }
      : null

    const streak = advanceStreak(streakStateOf(user), now)
    const stored = { dailyXp: user?.dailyXp ?? 0, dailyXpDate: user?.dailyXpDate ?? null }
    const before = xpEarnedToday(stored, now)
    const { dailyXp, dailyXpDate } = addDailyXp(stored, xpEarned, now)
    const totalXp = user?.xp ?? 0

    return {
      quality,
      xpEarned,
      xpBreakdown,
      sm2Result,
      pawn,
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
