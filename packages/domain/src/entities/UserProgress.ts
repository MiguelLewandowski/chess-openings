import { studyDayStart, studyDaysBetween } from './StudyDay'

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

  return { easinessFactor, interval, repetitions, nextReview: reviewDueFrom(now, interval) }
}

// THE ONE REVIEW RULE. `nextReview` is the instant from which the item is due, so every reader
// (queue, deck, dashboard, profile, reminder e-mail, mistake and safety cards) only asks whether
// it has passed.
//
// An item is due from the first minute of its Brasília day: what comes back today is there at
// any hour. Midnight alone would turn 23h50 and 0h10 into a one-day interval, so the student's
// last practice must also be at least this old for a repetition to count as a review.
export const REVIEW_MIN_GAP_MS = 8 * 60 * 60 * 1000

const later = (a: Date, b: Date): Date => (a.getTime() >= b.getTime() ? a : b)
const afterGap = (practicedAt: Date): Date => new Date(practicedAt.getTime() + REVIEW_MIN_GAP_MS)

export function reviewDueFrom(practicedAt: Date, intervalDays: number): Date {
  return later(studyDayStart(practicedAt, intervalDays), afterGap(practicedAt))
}

export function isReviewDue(nextReview: Date, now: Date): boolean {
  return nextReview.getTime() <= now.getTime()
}

// A practice before the review is due: redoing a lesson on the day it was learned, or
// rehearsing a line that comes back next week.
export function isEarlyPractice(current: SM2Result | null, now: Date = new Date()): boolean {
  return current !== null && !isReviewDue(current.nextReview, now)
}

// The student had met the item before, its day had come and the last practice is far enough back:
// this practice is a review of the day. A first practice is learning, an early one is training.
export function countsAsReview(current: SM2Result | null, now: Date = new Date()): boolean {
  return current !== null && !isEarlyPractice(current, now)
}

export interface ScheduledPractice {
  sm2Result: SM2Result
  early: boolean
}

// SM-2 assumes each answer comes after the interval it set; spacing is what makes a success
// worth a longer interval. So, as in Anki and SuperMemo, a practice before the review is due
// is extra training, not a review: a success leaves the interval untouched (otherwise
// repeating a lesson twice in a day would jump from "tomorrow" to "in 6 days") and only keeps
// the review REVIEW_MIN_GAP_MS away from this practice, while a failure is still evidence of
// forgetting and brings the line back tomorrow. An early practice never stretches the interval.
export function schedulePractice(current: SM2Result | null, quality: number, now: Date = new Date()): ScheduledPractice {
  const early = isEarlyPractice(current, now)
  if (current && early && quality >= 3) {
    return { sm2Result: { ...current, nextReview: later(current.nextReview, afterGap(now)) }, early }
  }
  return { sm2Result: applySM2(current ?? INITIAL_SM2_STATE, quality, now), early }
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
