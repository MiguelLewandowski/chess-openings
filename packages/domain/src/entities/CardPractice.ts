import { addDailyXp, dailyGoalProgress, effectiveDailyGoal, xpEarnedToday, type DailyGoalProgress } from './DailyGoal'
import { levelFromXp, type LevelProgress } from './Level'
import { capPuzzleXp, puzzleXpToday, type PuzzleXpEntry } from './PuzzleLimits'
import { advanceStreak, streakStateOf, type StreakAdvance } from './Streak'
import { isEarlyPractice, schedulePractice, type SM2Result } from './UserProgress'
import type { UserStreak } from '../repositories/IUserRepository'

// What an answer to a card is worth, whatever the card asks: a mistake from a game, a safety
// question, a move of the student's repertoire.

// How far back the XP of the day is read: more than a Brasília day, whatever the hour.
export const XP_LOOKBACK_MS = 36 * 3_600_000

export interface CardPractice {
  quality: number
  // The card's next SM-2 state, to persist.
  sm2: SM2Result
  // Practised before its day: extra training.
  early: boolean
  xpEarned: number
  dailyCapReached: boolean
  streak: StreakAdvance
  dailyXp: number
  dailyXpDate: Date
  dailyGoal: DailyGoalProgress
  levelAfter: LevelProgress
}

export function practiceCard(
  card: { sm2: SM2Result; quality: number; xp: (due: boolean) => number },
  { user, paid }: { user: UserStreak | null; paid: readonly PuzzleXpEntry[] },
  now: Date,
): CardPractice {
  const early = isEarlyPractice(card.sm2, now)
  const { sm2Result } = schedulePractice(card.sm2, card.quality, now)
  const base = card.xp(!early)
  const xpEarned = capPuzzleXp(base, puzzleXpToday(paid, now))
  const day = { dailyXp: user?.dailyXp ?? 0, dailyXpDate: user?.dailyXpDate ?? null }
  const { dailyXp, dailyXpDate } = addDailyXp(day, xpEarned, now)
  return {
    quality: card.quality,
    sm2: sm2Result,
    early,
    xpEarned,
    dailyCapReached: xpEarned < base,
    streak: advanceStreak(streakStateOf(user), now),
    dailyXp,
    dailyXpDate,
    dailyGoal: dailyGoalProgress(dailyXp, effectiveDailyGoal(user?.dailyGoal ?? null), xpEarnedToday(day, now)),
    levelAfter: levelFromXp((user?.xp ?? 0) + xpEarned),
  }
}
