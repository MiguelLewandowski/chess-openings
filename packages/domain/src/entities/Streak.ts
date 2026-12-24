import { brasiliaDay } from './StudyReminder'
import { studyDaysBetween, studyDaysMissed } from './StudyDay'

// Study days in a run, on the Brasília calendar (see StudyDay). Two days off in a week, Monday to
// Sunday, do not break it: nothing to earn, hold or spend, and they come back every Monday. A day
// off is not counted as studied, it only keeps the run alive.
//
// By the letter of the rule a run survives four days in a row away, from Saturday to Tuesday: two
// off in each week. It is accepted: whoever is back on Wednesday did not quit.
export const REST_DAYS_PER_WEEK = 2
// Days off kept on the student: enough for the week the rule looks at and the one the profile draws.
export const REST_DAYS_KEPT = 14

const DAY_MS = 24 * 60 * 60 * 1000

export interface StreakState {
  lastStudyDate: Date | null
  streak: number
  // The longest run ever.
  best: number
  // Days off inside the current run (YYYY-MM-DD, Brasília).
  restDays: string[]
}

export interface StreakAdvance {
  streak: number
  best: number
  // To store in place of the ones the student had.
  restDays: string[]
  // Days off taken since the last study day.
  newRestDays: string[]
}

// The habit columns of a user as the ports read them.
export interface StoredStreak {
  lastStudyDate: Date | null
  streak: number
  bestStreak: number
  frozenDays: string[]
}

export function streakStateOf(user: StoredStreak | null): StreakState {
  return { lastStudyDate: user?.lastStudyDate ?? null, streak: user?.streak ?? 0, best: user?.bestStreak ?? 0, restDays: user?.frozenDays ?? [] }
}

// Monday of the week the day is in.
function weekOf(day: string): number {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS)
  // Day 0 (1970-01-01) was a Thursday.
  return n - ((n + 3) % 7)
}

// Whether the days missed fit the days off of their weeks, next to the ones already taken. Only
// those weeks are looked at: a past week is settled.
export function restDaysCover(taken: readonly string[], missed: readonly string[]): boolean {
  const all = [...new Set([...taken, ...missed])]
  return missed.every((day) => all.filter((other) => weekOf(other) === weekOf(day)).length <= REST_DAYS_PER_WEEK)
}

export const keepRestDays = (days: readonly string[]): string[] => [...new Set(days)].sort().slice(-REST_DAYS_KEPT)

// The run after studying `now`. Days off that do not fit the week start it over, with a clean
// slate: the days off of the run that ended do not weigh on the new one.
export function advanceStreak({ lastStudyDate, streak, best, restDays }: StreakState, now: Date = new Date()): StreakAdvance {
  const run = (length: number, days: string[], newRestDays: string[]): StreakAdvance => ({
    streak: length,
    best: Math.max(best, length),
    restDays: days,
    newRestDays,
  })
  if (!lastStudyDate) return run(1, [], [])
  if (studyDaysBetween(lastStudyDate, now) <= 0) return run(streak, restDays, [])

  const missed = studyDaysMissed(lastStudyDate, now)
  if (!restDaysCover(restDays, missed)) return run(1, [], [])
  return run(streak + 1, keepRestDays([...restDays, ...missed]), missed)
}

// The stored run is only recalculated when the student studies, so after days away the database
// still holds the old count. This is the value to show: the run is alive while the days missed so
// far (today is not one yet) fit the days off of their week.
export function currentStreak(user: StoredStreak, now: Date = new Date()): number {
  if (!user.lastStudyDate) return 0
  return restDaysCover(user.frozenDays, studyDaysMissed(user.lastStudyDate, now)) ? user.streak : 0
}

// How many of this week's days off are still to use.
export function restDaysLeft(user: StoredStreak, now: Date = new Date()): number {
  const missed = user.lastStudyDate ? studyDaysMissed(user.lastStudyDate, now) : []
  const week = weekOf(brasiliaDay(now))
  const used = new Set([...user.frozenDays, ...missed].filter((day) => weekOf(day) === week)).size
  return Math.max(0, REST_DAYS_PER_WEEK - used)
}
