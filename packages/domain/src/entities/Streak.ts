import { studyDaysBetween, studyDaysMissed } from './StudyDay'

// Days are counted on the Brasília calendar (see StudyDay).
// Streak protection, as Brilliant does it: earned by studying, never bought. Each full week of
// streak earns one, at most MAX_STREAK_FREEZES are held, and they are spent on their own when a
// day is missed. A protected day pays nothing; it only keeps the count alive.
export const STREAK_FREEZE_EVERY_DAYS = 7
export const MAX_STREAK_FREEZES = 2
// Days saved by a freeze kept on the student: enough for the week the profile draws.
export const FROZEN_DAYS_KEPT = 14

export interface StreakState {
  lastStudyDate: Date | null
  streak: number
  freezes: number
}

export interface StreakAdvance {
  streak: number
  freezes: number
  // Freezes spent to cover the days missed since the last study day, and those days
  // (YYYY-MM-DD, Brasília): saved by a freeze, not studied.
  usedFreezes: number
  frozenDays: string[]
  earnedFreeze: boolean
}

// The streak after studying `now`. A gap the freezes cannot fully cover restarts the streak and
// keeps them for the next time: spending them for nothing would only add a loss to the reset.
export function advanceStreak({ lastStudyDate, streak, freezes }: StreakState, now: Date = new Date()): StreakAdvance {
  if (!lastStudyDate) return { streak: 1, freezes, usedFreezes: 0, frozenDays: [], earnedFreeze: false }

  const gap = studyDaysBetween(lastStudyDate, now)
  if (gap <= 0) return { streak, freezes, usedFreezes: 0, frozenDays: [], earnedFreeze: false }

  const missed = gap - 1
  if (missed > freezes) return { streak: 1, freezes, usedFreezes: 0, frozenDays: [], earnedFreeze: false }

  const next = streak + 1
  const left = freezes - missed
  const earnedFreeze = next % STREAK_FREEZE_EVERY_DAYS === 0 && left < MAX_STREAK_FREEZES
  return {
    streak: next,
    freezes: left + (earnedFreeze ? 1 : 0),
    usedFreezes: missed,
    frozenDays: missed > 0 ? studyDaysMissed(lastStudyDate, now) : [],
    earnedFreeze,
  }
}
