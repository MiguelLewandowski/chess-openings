import { studyDaysBetween } from './StudyDay'

// The student picks how much to study per day, in XP. A perfect new line pays 15 XP and a review
// 5 to 10 (see the XP rule in PracticeScore), so the default 20 takes two or three lines of real
// study, while two easy reviews alone stay short of it. Duolingo learned that tying
// the streak to the goal made people quit (an ambitious goal was harder to keep): here the
// streak only needs one finished exercise, and the goal is a separate, optional target.
export const DAILY_GOAL_OPTIONS = [10, 20, 30, 50] as const
export type DailyGoalOption = (typeof DAILY_GOAL_OPTIONS)[number]
export const DEFAULT_DAILY_GOAL: DailyGoalOption = 20

export function isDailyGoalOption(value: number): value is DailyGoalOption {
  return (DAILY_GOAL_OPTIONS as readonly number[]).includes(value)
}

// The goal in force: the student's choice, or the default while there is none.
export function effectiveDailyGoal(stored: number | null): DailyGoalOption {
  return stored !== null && isDailyGoalOption(stored) ? stored : DEFAULT_DAILY_GOAL
}

// XP earned on one calendar day. Stored as a running total plus the day it belongs to, so a new
// day starts at zero without a nightly job.
export interface DailyXp {
  dailyXp: number
  dailyXpDate: Date | null
}

export function xpEarnedToday({ dailyXp, dailyXpDate }: DailyXp, now: Date = new Date()): number {
  if (!dailyXpDate) return 0
  return studyDaysBetween(dailyXpDate, now) === 0 ? dailyXp : 0
}

export function addDailyXp(stored: DailyXp, earned: number, now: Date = new Date()): { dailyXp: number; dailyXpDate: Date } {
  return { dailyXp: xpEarnedToday(stored, now) + earned, dailyXpDate: now }
}

export interface DailyGoalProgress {
  xp: number
  goal: number
  // Share of the goal done, 0 to 1 (what the ring draws).
  ratio: number
  reached: boolean
  // Only with `before`: this XP gain is the one that crossed the goal.
  reachedNow?: boolean
}

export function dailyGoalProgress(xp: number, goal: number, before?: number): DailyGoalProgress {
  const progress: DailyGoalProgress = { xp, goal, ratio: goal > 0 ? Math.min(1, xp / goal) : 1, reached: xp >= goal }
  if (before !== undefined) progress.reachedNow = before < goal && xp >= goal
  return progress
}
