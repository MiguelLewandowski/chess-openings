import {
  PUZZLE_START_RATING,
  expectedPuzzleScore,
  puzzleComboBonus,
  puzzleResult,
  puzzleXp,
  ratePuzzle,
  type PuzzlePlayer,
  type PuzzleResult,
  type PuzzleRun,
} from '../entities/PuzzleRating'
import { addDailyXp, dailyGoalProgress, effectiveDailyGoal, xpEarnedToday, type DailyGoalProgress } from '../entities/DailyGoal'
import { advanceStreak, type StreakAdvance } from '../entities/Streak'
import { levelFromXp, type LevelProgress } from '../entities/Level'
import type { IPuzzleRepository } from '../repositories/IPuzzleRepository'
import type { IUserRepository } from '../repositories/IUserRepository'

export class PuzzleNotFoundError extends Error {
  constructor(puzzleId: string) {
    super(`Puzzle ${puzzleId} not found.`)
    this.name = 'PuzzleNotFoundError'
  }
}

export interface SolvePuzzleInput {
  userId: string
  puzzleId: string
  run: PuzzleRun
}

export interface SolvePuzzleResult {
  result: PuzzleResult
  rated: boolean
  ratingBefore: number
  ratingAfter: number
  // The student's puzzle rating after this attempt, to persist.
  player: PuzzlePlayer
  xpEarned: number
  comboBonus: number
  solvedInARow: number
  streak: StreakAdvance
  dailyXp: number
  dailyXpDate: Date
  dailyGoal: DailyGoalProgress
  levelBefore: LevelProgress
  levelAfter: LevelProgress
}

// One finished puzzle. Like CompleteExercise it only computes: the caller persists the attempt,
// the rating, the XP and the streak in one transaction.
export class SolvePuzzle {
  constructor(
    private readonly puzzleRepo: IPuzzleRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async execute({ userId, puzzleId, run }: SolvePuzzleInput, now: Date = new Date()): Promise<SolvePuzzleResult> {
    const [puzzle, stored, attempted, inARow, user] = await Promise.all([
      this.puzzleRepo.findPuzzle(puzzleId),
      this.puzzleRepo.findPlayer(userId),
      this.puzzleRepo.hasAttempted(userId, puzzleId),
      this.puzzleRepo.solvedInARow(userId),
      this.userRepo.findStreak(userId),
    ])
    if (!puzzle) throw new PuzzleNotFoundError(puzzleId)

    const before: PuzzlePlayer = stored ?? { rating: PUZZLE_START_RATING, ratedAttempts: 0 }
    const result = puzzleResult(run)
    // Lichess rates only the first try: a puzzle seen before would be a free win.
    const rated = !attempted
    const player = rated ? { rating: ratePuzzle(before, puzzle.rating, result).rating, ratedAttempts: before.ratedAttempts + 1 } : before

    const solvedInARow = result === 'solved' ? inARow + 1 : 0
    const base = puzzleXp(result, expectedPuzzleScore(before.rating, puzzle.rating), rated)
    // The combo only tops up a puzzle that already pays: replays and easy ones stay at zero.
    const comboBonus = base > 0 ? puzzleComboBonus(solvedInARow) : 0
    const xpEarned = base + comboBonus

    const streak = advanceStreak(
      { lastStudyDate: user?.lastStudyDate ?? null, streak: user?.streak ?? 0, freezes: user?.streakFreezes ?? 0 },
      now,
    )
    const day = { dailyXp: user?.dailyXp ?? 0, dailyXpDate: user?.dailyXpDate ?? null }
    const xpBefore = xpEarnedToday(day, now)
    const { dailyXp, dailyXpDate } = addDailyXp(day, xpEarned, now)
    const totalXp = user?.xp ?? 0

    return {
      result,
      rated,
      ratingBefore: before.rating,
      ratingAfter: player.rating,
      player,
      xpEarned,
      comboBonus,
      solvedInARow,
      streak,
      dailyXp,
      dailyXpDate,
      dailyGoal: dailyGoalProgress(dailyXp, effectiveDailyGoal(user?.dailyGoal ?? null), xpBefore),
      levelBefore: levelFromXp(totalXp),
      levelAfter: levelFromXp(totalXp + xpEarned),
    }
  }
}
