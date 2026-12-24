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

// What the days away are counted from: the interval, and for the line of a lesson the last practice
// and the game that brought it back, if one did.
export interface TimeAway {
  interval: number
  practicedAt: Date
  // The student left this line in a game, and so it came back before its interval was over.
  leftBookAt: Date | null
}

export type PractisedState = SM2Result & TimeAway

// THE ONE RULE OF HOW LONG AN ITEM WAS AWAY. It is the interval that was set: extra training in
// between costs nothing and a late review earns nothing. Only a line a game brought back has not
// lived its interval, so there the days that really went by since the last practice count.
export function daysAway({ interval, practicedAt, leftBookAt }: TimeAway, now: Date = new Date()): number {
  if (leftBookAt === null) return interval
  return Math.max(1, Math.min(interval, studyDaysBetween(practicedAt, now)))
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
//
// Both start from the days the item was away (see daysAway). For a line a game brought back, an
// early success also writes them down as its interval: the practice clears the mark of the game,
// and tomorrow's review must not take the old interval for one that went by. A card no game can
// bring back is a plain SM2Result.
export function schedulePractice(current: SM2Result | PractisedState | null, quality: number, now: Date = new Date()): ScheduledPractice {
  const early = isEarlyPractice(current, now)
  if (!current) return { sm2Result: applySM2(INITIAL_SM2_STATE, quality, now), early }
  const { easinessFactor, repetitions, nextReview } = current
  const interval = 'leftBookAt' in current ? daysAway(current, now) : current.interval
  if (early && quality >= 3) {
    return { sm2Result: { easinessFactor, interval, repetitions, nextReview: later(nextReview, afterGap(now)) }, early }
  }
  return { sm2Result: applySM2({ easinessFactor, interval, repetitions }, quality, now), early }
}
