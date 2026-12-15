import { judgePomodoro, type PomodoroVerdict } from '../entities/Pomodoro'
import { addDailyXp, dailyGoalProgress, effectiveDailyGoal, xpEarnedToday, type DailyGoalProgress } from '../entities/DailyGoal'
import { levelFromXp, type LevelProgress } from '../entities/Level'
import type { IPomodoroRepository } from '../repositories/IPomodoroRepository'
import type { IUserRepository } from '../repositories/IUserRepository'

export interface CompletePomodoroInput {
  userId: string
  startedAt: Date
  endedAt: Date
}

export interface CompletePomodoroResult {
  verdict: PomodoroVerdict
  dailyXp: number
  dailyXpDate: Date | null
  dailyGoal: DailyGoalProgress
  levelBefore: LevelProgress
  levelAfter: LevelProgress
}

// A focus block the browser says is over. The verdict comes from what the server knows (the
// exercises recorded in those minutes); the caller persists a counted focus with its XP.
export class CompletePomodoro {
  constructor(
    private readonly pomodoroRepo: IPomodoroRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async execute({ userId, startedAt, endedAt }: CompletePomodoroInput, now: Date = new Date()): Promise<CompletePomodoroResult> {
    const [practicesInWindow, overlapping, user] = await Promise.all([
      this.pomodoroRepo.countPracticesBetween(userId, startedAt, endedAt),
      this.pomodoroRepo.hasCountedOverlap(userId, startedAt, endedAt),
      this.userRepo.findStreak(userId),
    ])

    const verdict = judgePomodoro({ startedAt, endedAt, now, practicesInWindow, overlapping })
    const stored = { dailyXp: user?.dailyXp ?? 0, dailyXpDate: user?.dailyXpDate ?? null }
    const before = xpEarnedToday(stored, now)
    const after = verdict.counted ? addDailyXp(stored, verdict.xp, now) : { dailyXp: before, dailyXpDate: stored.dailyXpDate }
    const xp = user?.xp ?? 0

    return {
      verdict,
      dailyXp: after.dailyXp,
      dailyXpDate: after.dailyXpDate,
      dailyGoal: dailyGoalProgress(after.dailyXp, effectiveDailyGoal(user?.dailyGoal ?? null), before),
      levelBefore: levelFromXp(xp),
      levelAfter: levelFromXp(xp + verdict.xp),
    }
  }
}
