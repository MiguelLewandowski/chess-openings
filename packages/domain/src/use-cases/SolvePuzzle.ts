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
import { capPuzzleXp, judgePuzzleAnswer, puzzleXpToday, type PuzzleAnswerVerdict } from '../entities/PuzzleLimits'
import type { IPuzzleRepository } from '../repositories/IPuzzleRepository'
import type { IUserRepository } from '../repositories/IUserRepository'

export class PuzzleNotFoundError extends Error {
  constructor(puzzleId: string) {
    super(`Puzzle ${puzzleId} not found.`)
    this.name = 'PuzzleNotFoundError'
  }
}

export class PuzzleAnswerRefusedError extends Error {
  constructor(readonly reason: Exclude<PuzzleAnswerVerdict, 'ok'>) {
    super(reason === 'not-served' ? 'This puzzle was not served to the student.' : 'Answer sent too fast after the puzzle was served.')
    this.name = 'PuzzleAnswerRefusedError'
  }
}

// How far back the XP of the day is read: more than a Brasília day, whatever the hour.
const XP_LOOKBACK_MS = 36 * 3_600_000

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
  // The day's puzzle XP cap held back part (or all) of what this answer would pay.
  dailyCapReached: boolean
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
    const [puzzle, stored, attempted, inARow, user, servedAt, paid] = await Promise.all([
      this.puzzleRepo.findPuzzle(puzzleId),
      this.puzzleRepo.findPlayer(userId),
      this.puzzleRepo.hasAttempted(userId, puzzleId),
      this.puzzleRepo.solvedInARow(userId),
      this.userRepo.findStreak(userId),
      this.puzzleRepo.servedAt(userId, puzzleId),
      this.puzzleRepo.puzzleXpSince(userId, new Date(now.getTime() - XP_LOOKBACK_MS)),
    ])
    if (!puzzle) throw new PuzzleNotFoundError(puzzleId)
    const verdict = judgePuzzleAnswer(servedAt, now)
    if (verdict !== 'ok') throw new PuzzleAnswerRefusedError(verdict)

    const before: PuzzlePlayer = stored ?? { rating: PUZZLE_START_RATING, ratedAttempts: 0 }
    const result = puzzleResult(run)
    // Lichess rates only the first try: a puzzle seen before would be a free win.
    const rated = !attempted
    const player = rated ? { rating: ratePuzzle(before, puzzle.rating, result).rating, ratedAttempts: before.ratedAttempts + 1 } : before

    // A replay neither grows nor breaks the run: it is not a rated answer.
    const solvedInARow = !rated ? inARow : result === 'solved' ? inARow + 1 : 0
    const base = puzzleXp(result, expectedPuzzleScore(before.rating, puzzle.rating), rated)
    // The combo only tops up a puzzle that already pays: replays and easy ones stay at zero.
    const comboBonus = base > 0 ? puzzleComboBonus(solvedInARow) : 0
    const xpEarned = capPuzzleXp(base + comboBonus, puzzleXpToday(paid, now))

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
      dailyCapReached: xpEarned < base + comboBonus,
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
