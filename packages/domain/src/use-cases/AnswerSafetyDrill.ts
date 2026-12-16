import { gradeSafetyAnswer, safetyDrillXp, SAFETY_QUALITY, type SafetyGrade } from '../entities/SafetyDrill'
import { capPuzzleXp, judgePuzzleAnswer, puzzleXpToday, type PuzzleAnswerVerdict } from '../entities/PuzzleLimits'
import { isEarlyPractice, schedulePractice, type SM2Result } from '../entities/UserProgress'
import { addDailyXp, dailyGoalProgress, effectiveDailyGoal, xpEarnedToday, type DailyGoalProgress } from '../entities/DailyGoal'
import { advanceStreak, type StreakAdvance } from '../entities/Streak'
import { levelFromXp, type LevelProgress } from '../entities/Level'
import type { ISafetyDrillRepository } from '../repositories/ISafetyDrillRepository'
import type { IPuzzleRepository } from '../repositories/IPuzzleRepository'
import type { IUserRepository } from '../repositories/IUserRepository'
import type { IBoardSafety } from '../services/IBoardSafety'
import { BuildSafetyDrill, type SafetyDrill } from './BuildSafetyDrill'

export class SafetyCardNotFoundError extends Error {
  constructor(cardId: string) {
    super(`Safety card ${cardId} not found.`)
    this.name = 'SafetyCardNotFoundError'
  }
}

export class SafetyAnswerRefusedError extends Error {
  constructor(readonly reason: Exclude<PuzzleAnswerVerdict, 'ok'>) {
    super(reason === 'not-served' ? 'This card was not served to the student.' : 'Answer sent too fast after the card was served.')
    this.name = 'SafetyAnswerRefusedError'
  }
}

// How far back the XP of the day is read: more than a Brasília day, whatever the hour.
const XP_LOOKBACK_MS = 36 * 3_600_000

export interface AnswerSafetyDrillResult extends SafetyGrade {
  drill: SafetyDrill
  quality: number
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

// One answer to a safety card. The server grades it: the answer is computed again from the
// position (the browser never had it). Like the other cards it only computes; the caller stores
// the attempt, the schedule, the XP and the streak in one transaction.
export class AnswerSafetyDrill {
  constructor(
    private readonly cards: ISafetyDrillRepository,
    private readonly puzzleRepo: IPuzzleRepository,
    private readonly userRepo: IUserRepository,
    private readonly board: IBoardSafety,
  ) {}

  async execute({ userId, cardId, squares }: { userId: string; cardId: string; squares: readonly string[] }, now: Date = new Date()): Promise<AnswerSafetyDrillResult> {
    const [card, user, paid] = await Promise.all([
      this.cards.findState(userId, cardId),
      this.userRepo.findStreak(userId),
      this.puzzleRepo.puzzleXpSince(userId, new Date(now.getTime() - XP_LOOKBACK_MS)),
    ])
    if (!card) throw new SafetyCardNotFoundError(cardId)
    const verdict = judgePuzzleAnswer(card.servedAt, now)
    if (verdict !== 'ok') throw new SafetyAnswerRefusedError(verdict)
    const built = new BuildSafetyDrill(this.board).execute(card.kind, card.source)
    // The card was built from this same position; it can only fail if the rules changed.
    if ('rejected' in built) throw new SafetyCardNotFoundError(cardId)
    const { drill } = built

    const grade = gradeSafetyAnswer(drill.answer, squares)
    const quality = SAFETY_QUALITY[grade.result]
    const early = isEarlyPractice(card.sm2, now)
    const { sm2Result } = schedulePractice(card.sm2, quality, now)
    const base = safetyDrillXp(grade.result, !early)
    const xpEarned = capPuzzleXp(base, puzzleXpToday(paid, now))

    const streak = advanceStreak({ lastStudyDate: user?.lastStudyDate ?? null, streak: user?.streak ?? 0, freezes: user?.streakFreezes ?? 0 }, now)
    const day = { dailyXp: user?.dailyXp ?? 0, dailyXpDate: user?.dailyXpDate ?? null }
    const xpBefore = xpEarnedToday(day, now)
    const { dailyXp, dailyXpDate } = addDailyXp(day, xpEarned, now)

    return {
      ...grade,
      drill,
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
