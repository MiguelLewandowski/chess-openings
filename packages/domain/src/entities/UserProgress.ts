import { studyDaysBetween } from './StudyDay'

export interface SM2State {
  easinessFactor: number
  interval: number
  repetitions: number
}

// State of an item never practised: SM-2's standard starting easiness, no interval yet.
export const INITIAL_SM2_STATE: SM2State = { easinessFactor: 2.5, interval: 0, repetitions: 0 }

// Anki's convention for a "mature" card: once the interval reaches three weeks, the item is
// considered consolidated in long-term memory.
export const MATURE_INTERVAL_DAYS = 21

export interface SM2Result extends SM2State {
  nextReview: Date
}

export function applySM2(current: SM2State, quality: number, now: Date = new Date()): SM2Result {
  let { easinessFactor, interval, repetitions } = current

  if (quality >= 3) {
    if (repetitions === 0) interval = 1
    else if (repetitions === 1) interval = 6
    else interval = Math.round(interval * easinessFactor)
    repetitions += 1
  } else {
    repetitions = 0
    interval = 1
  }

  easinessFactor = Math.max(
    1.3,
    easinessFactor + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)
  )

  const nextReview = new Date(now)
  nextReview.setDate(nextReview.getDate() + interval)

  return { easinessFactor, interval, repetitions, nextReview }
}

// Whole calendar days between the two dates, ignoring the time of day.
export function calendarDaysBetween(from: Date, to: Date): number {
  const start = new Date(from)
  start.setHours(0, 0, 0, 0)
  const end = new Date(to)
  end.setHours(0, 0, 0, 0)
  return Math.round((end.getTime() - start.getTime()) / 86_400_000)
}

// A practice is early when the day of its review has not come yet: redoing a lesson on the
// day it was learned, or rehearsing a line that is due next week. A review due later today
// already counts as due, so the student who opens the app in the morning is not penalised.
export function isEarlyPractice(current: SM2Result | null, now: Date = new Date()): boolean {
  return current !== null && calendarDaysBetween(now, current.nextReview) > 0
}

export interface ScheduledPractice {
  sm2Result: SM2Result
  early: boolean
}

// SM-2 assumes each answer comes after the interval it set; spacing is what makes a success
// worth a longer interval. So, as in Anki and SuperMemo, a practice before the review is due
// is extra training, not a review: a success leaves the schedule untouched (otherwise
// repeating a lesson twice in a day would jump from "tomorrow" to "in 6 days"), while a
// failure is still evidence of forgetting and brings the line back tomorrow. An early
// practice can only shorten the interval, never stretch it.
export function schedulePractice(current: SM2Result | null, quality: number, now: Date = new Date()): ScheduledPractice {
  const early = isEarlyPractice(current, now)
  if (current && early && quality >= 3) return { sm2Result: current, early }
  return { sm2Result: applySM2(current ?? INITIAL_SM2_STATE, quality, now), early }
}

export function calcStreak(lastStudyDate: Date | null, currentStreak: number): number {
  if (!lastStudyDate) return 1

  const diffDays = calendarDaysBetween(lastStudyDate, new Date())

  if (diffDays === 0) return currentStreak
  if (diffDays === 1) return currentStreak + 1
  return 1
}

// The stored streak is only recalculated when an exercise is completed, so after a missed
// day the database still holds the old count. This is the value to show: a streak survives
// until the end of the day after the last study session (Brasília calendar), then it is broken. Each streak freeze
// held covers one more missed day (see advanceStreak, which spends them on the next study day). They
// are not optional: whoever forgets them shows a protected streak as broken.
export function currentStreak(lastStudyDate: Date | null, storedStreak: number, freezes: number, now: Date = new Date()): number {
  if (!lastStudyDate) return 0
  return studyDaysBetween(lastStudyDate, now) <= 1 + freezes ? storedStreak : 0
}
