import { capCoordinateXp, judgeCoordinateRound, scoreCoordinateRound, type CoordinateRoundInput, type CoordinateRoundScore, type CoordinateRoundVerdict } from '../entities/CoordinateDrill'
import { addDailyXp, dailyGoalProgress, effectiveDailyGoal, xpEarnedToday, type DailyGoalProgress } from '../entities/DailyGoal'
import { advanceStreak, type StreakAdvance } from '../entities/Streak'
import { levelFromXp, type LevelProgress } from '../entities/Level'
import type { ICoordinateRoundRepository } from '../repositories/ICoordinateRoundRepository'
import type { IUserRepository } from '../repositories/IUserRepository'

export class InvalidCoordinateRoundError extends Error {
  constructor(readonly reason: Exclude<CoordinateRoundVerdict, 'ok'>) {
    super(`Invalid coordinate round: ${reason}.`)
    this.name = 'InvalidCoordinateRoundError'
  }
}

// How far back the XP of the day is read: more than a Brasília day, whatever the hour.
const XP_LOOKBACK_MS = 36 * 3_600_000

export interface FinishCoordinateRoundResult extends CoordinateRoundScore {
  xpEarned: number
  dailyCapReached: boolean
  streak: StreakAdvance
  dailyXp: number
  dailyXpDate: Date
  dailyGoal: DailyGoalProgress
  levelAfter: LevelProgress
}

// A finished coordinate round. The domain grades every answer again (the browser only reports
// what was tapped), pays the small XP under the drill's own daily cap and counts the study day.
// Like the other cards it only computes; the caller stores the round, the XP and the streak.
export class FinishCoordinateRound {
  constructor(
    private readonly rounds: ICoordinateRoundRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async execute({ userId, round }: { userId: string; round: CoordinateRoundInput }, now: Date = new Date()): Promise<FinishCoordinateRoundResult> {
    const verdict = judgeCoordinateRound(round)
    if (verdict !== 'ok') throw new InvalidCoordinateRoundError(verdict)
    const [user, paid] = await Promise.all([this.userRepo.findStreak(userId), this.rounds.xpSince(userId, new Date(now.getTime() - XP_LOOKBACK_MS))])

    const score = scoreCoordinateRound(round.answers, round.kind ?? 'full')
    const xpEarned = capCoordinateXp(score.xp, paid, now)
    const streak = advanceStreak({ lastStudyDate: user?.lastStudyDate ?? null, streak: user?.streak ?? 0, freezes: user?.streakFreezes ?? 0 }, now)
    const day = { dailyXp: user?.dailyXp ?? 0, dailyXpDate: user?.dailyXpDate ?? null }
    const xpBefore = xpEarnedToday(day, now)
    const { dailyXp, dailyXpDate } = addDailyXp(day, xpEarned, now)

    return {
      ...score,
      xpEarned,
      dailyCapReached: xpEarned < score.xp,
      streak,
      dailyXp,
      dailyXpDate,
      dailyGoal: dailyGoalProgress(dailyXp, effectiveDailyGoal(user?.dailyGoal ?? null), xpBefore),
      levelAfter: levelFromXp((user?.xp ?? 0) + xpEarned),
    }
  }
}
