import { isValidRushScore, rushXp } from '../entities/PuzzleRush'
import { addDailyXp, dailyGoalProgress, effectiveDailyGoal, xpEarnedToday, type DailyGoalProgress } from '../entities/DailyGoal'
import { advanceStreak, type StreakAdvance } from '../entities/Streak'
import { levelFromXp, type LevelProgress } from '../entities/Level'
import { capPuzzleXp, judgeRushFinish, puzzleXpToday, type RushFinishVerdict } from '../entities/PuzzleLimits'
import type { IPuzzleRepository } from '../repositories/IPuzzleRepository'
import type { IUserRepository } from '../repositories/IUserRepository'

export class InvalidRushScoreError extends Error {
  constructor(score: number) {
    super(`Invalid rush score: ${score}.`)
    this.name = 'InvalidRushScoreError'
  }
}

export class RushRunRefusedError extends Error {
  constructor(readonly reason: Exclude<RushFinishVerdict, 'ok'> | 'unknown') {
    super(`Quick run refused: ${reason}.`)
    this.name = 'RushRunRefusedError'
  }
}

const XP_LOOKBACK_MS = 36 * 3_600_000

export interface FinishPuzzleRushInput {
  userId: string
  // The run the API started (and stored with the puzzles it served).
  runId: string
  score: number
}

export interface FinishPuzzleRushResult {
  score: number
  best: number
  newBest: boolean
  xpEarned: number
  streak: StreakAdvance
  dailyXp: number
  dailyXpDate: Date | null
  dailyGoal: DailyGoalProgress
  levelAfter: LevelProgress
}

// A quick run that ended, closed once, inside its clock (see judgeRushFinish). It never touches
// the puzzle rating; it pays a little capped XP, keeps the best score and, with at least one puzzle solved, counts the day in the streak.
export class FinishPuzzleRush {
  constructor(
    private readonly puzzleRepo: IPuzzleRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async execute({ userId, runId, score }: FinishPuzzleRushInput, now: Date = new Date()): Promise<FinishPuzzleRushResult> {
    if (!isValidRushScore(score)) throw new InvalidRushScoreError(score)
    const [player, user, run, paid] = await Promise.all([
      this.puzzleRepo.findPlayer(userId),
      this.userRepo.findStreak(userId),
      this.puzzleRepo.findRushRun(userId, runId),
      this.puzzleRepo.puzzleXpSince(userId, new Date(now.getTime() - XP_LOOKBACK_MS)),
    ])
    if (!run) throw new RushRunRefusedError('unknown')
    const verdict = judgeRushFinish(run, score, now)
    if (verdict !== 'ok') throw new RushRunRefusedError(verdict)

    const previousBest = player?.rushBest ?? 0
    const xpEarned = capPuzzleXp(rushXp(score), puzzleXpToday(paid, now), true)
    const state = { lastStudyDate: user?.lastStudyDate ?? null, streak: user?.streak ?? 0, freezes: user?.streakFreezes ?? 0 }
    const streak: StreakAdvance =
      score > 0 ? advanceStreak(state, now) : { streak: state.streak, freezes: state.freezes, usedFreezes: 0, frozenDays: [], earnedFreeze: false }

    const day = { dailyXp: user?.dailyXp ?? 0, dailyXpDate: user?.dailyXpDate ?? null }
    const xpBefore = xpEarnedToday(day, now)
    const after = xpEarned > 0 ? addDailyXp(day, xpEarned, now) : { dailyXp: xpBefore, dailyXpDate: day.dailyXpDate }

    return {
      score,
      best: Math.max(previousBest, score),
      newBest: score > previousBest,
      xpEarned,
      streak,
      dailyXp: after.dailyXp,
      dailyXpDate: after.dailyXpDate,
      dailyGoal: dailyGoalProgress(after.dailyXp, effectiveDailyGoal(user?.dailyGoal ?? null), xpBefore),
      levelAfter: levelFromXp((user?.xp ?? 0) + xpEarned),
    }
  }
}
