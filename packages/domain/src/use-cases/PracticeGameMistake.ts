import { GAME_MISTAKE_QUALITY, gameMistakeXp } from '../entities/GameMistake'
import { puzzleResult, type PuzzleResult, type PuzzleRun } from '../entities/PuzzleRating'
import { capPuzzleXp, judgePuzzleAnswer, puzzleXpToday, type PuzzleAnswerVerdict } from '../entities/PuzzleLimits'
import { isEarlyPractice, schedulePractice, type SM2Result } from '../entities/UserProgress'
import { addDailyXp, dailyGoalProgress, effectiveDailyGoal, xpEarnedToday, type DailyGoalProgress } from '../entities/DailyGoal'
import { advanceStreak, type StreakAdvance } from '../entities/Streak'
import { levelFromXp, type LevelProgress } from '../entities/Level'
import type { IGameMistakeRepository } from '../repositories/IGameMistakeRepository'
import type { IPuzzleRepository } from '../repositories/IPuzzleRepository'
import type { IUserRepository } from '../repositories/IUserRepository'

export class GameMistakeNotFoundError extends Error {
  constructor(mistakeId: string) {
    super(`Mistake card ${mistakeId} not found.`)
    this.name = 'GameMistakeNotFoundError'
  }
}

export class GameMistakeAnswerRefusedError extends Error {
  constructor(readonly reason: Exclude<PuzzleAnswerVerdict, 'ok'>) {
    super(reason === 'not-served' ? 'This card was not served to the student.' : 'Answer sent too fast after the card was served.')
    this.name = 'GameMistakeAnswerRefusedError'
  }
}

// How far back the XP of the day is read: more than a Brasília day, whatever the hour.
const XP_LOOKBACK_MS = 36 * 3_600_000

export interface PracticeGameMistakeResult {
  result: PuzzleResult
  quality: number
  // The card's next SM-2 state, to persist.
  sm2: SM2Result
  early: boolean
  xpEarned: number
  dailyCapReached: boolean
  streak: StreakAdvance
  dailyXp: number
  dailyXpDate: Date
  dailyGoal: DailyGoalProgress
  levelAfter: LevelProgress
}

// One answer to a card made from the student's own mistake. Like SolvePuzzle it only computes:
// the caller stores the attempt, the schedule, the XP and the streak in one transaction. The card
// comes back by SM-2 until the student finds the move; it pays like a puzzle, only when due, and
// under the same daily cap as the puzzles.
export class PracticeGameMistake {
  constructor(
    private readonly mistakeRepo: IGameMistakeRepository,
    private readonly puzzleRepo: IPuzzleRepository,
    private readonly userRepo: IUserRepository,
  ) {}

  async execute({ userId, mistakeId, run }: { userId: string; mistakeId: string; run: PuzzleRun }, now: Date = new Date()): Promise<PracticeGameMistakeResult> {
    const [card, user, paid] = await Promise.all([
      this.mistakeRepo.findState(userId, mistakeId),
      this.userRepo.findStreak(userId),
      this.puzzleRepo.puzzleXpSince(userId, new Date(now.getTime() - XP_LOOKBACK_MS)),
    ])
    if (!card) throw new GameMistakeNotFoundError(mistakeId)
    const verdict = judgePuzzleAnswer(card.servedAt, now)
    if (verdict !== 'ok') throw new GameMistakeAnswerRefusedError(verdict)

    const result = puzzleResult(run)
    const quality = GAME_MISTAKE_QUALITY[result]
    const early = isEarlyPractice(card.sm2, now)
    const { sm2Result } = schedulePractice(card.sm2, quality, now)
    const base = gameMistakeXp(result, !early)
    const xpEarned = capPuzzleXp(base, puzzleXpToday(paid, now))

    const streak = advanceStreak(
      { lastStudyDate: user?.lastStudyDate ?? null, streak: user?.streak ?? 0, freezes: user?.streakFreezes ?? 0 },
      now,
    )
    const day = { dailyXp: user?.dailyXp ?? 0, dailyXpDate: user?.dailyXpDate ?? null }
    const xpBefore = xpEarnedToday(day, now)
    const { dailyXp, dailyXpDate } = addDailyXp(day, xpEarned, now)

    return {
      result,
      quality,
      sm2: sm2Result,
      early,
      xpEarned,
      dailyCapReached: xpEarned < base,
      streak,
      dailyXp,
      dailyXpDate,
      dailyGoal: dailyGoalProgress(dailyXp, effectiveDailyGoal(user?.dailyGoal ?? null), xpBefore),
      levelAfter: levelFromXp((user?.xp ?? 0) + xpEarned),
    }
  }
}
