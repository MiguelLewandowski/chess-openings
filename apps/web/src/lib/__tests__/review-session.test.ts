import { describe, it, expect } from 'vitest'
import type { DueReview } from '@/lib/api-client'
import {
  DAILY_REVIEW_LIMIT,
  addReviewedToday,
  parseReviewedToday,
  reviewQueueAfter,
  reviewSession,
  reviewedTodayCookie,
  secondsUntilMidnight,
} from '../review-session'

function review(id: string): DueReview {
  return {
    nextReview: new Date(2026, 11, 1).toISOString(),
    easinessFactor: 2.5,
    daysAway: 6,
    exercise: {
      id,
      title: `Exercise ${id}`,
      cardKind: null,
      studentMoves: 6,
      lesson: { id: `lesson-${id}`, title: `Lesson ${id}`, order: 1, opening: { name: 'Caro-Kann', slug: 'caro-kann', language: 'pt' } },
    },
  }
}

const many = (count: number) => Array.from({ length: count }, (_, i) => review(`e${i}`))

describe('reviewSession', () => {
  it('caps a big backlog at the daily limit and leaves the rest for later', () => {
    expect(reviewSession(176, 0)).toEqual({ size: 20, total: 176, later: 156 })
  })

  it('takes everything when the backlog fits in the day', () => {
    expect(reviewSession(7, 0)).toEqual({ size: 7, total: 7, later: 0 })
  })

  it('subtracts what was already reviewed today', () => {
    expect(reviewSession(150, 8)).toEqual({ size: 12, total: 150, later: 138 })
  })

  it('is empty once the day is done, whatever is still due', () => {
    expect(reviewSession(156, DAILY_REVIEW_LIMIT)).toEqual({ size: 0, total: 156, later: 156 })
    expect(reviewSession(156, DAILY_REVIEW_LIMIT + 3)).toEqual({ size: 0, total: 156, later: 156 })
  })

  it('uses twenty as the daily limit', () => {
    expect(DAILY_REVIEW_LIMIT).toBe(20)
  })
})

describe('reviewQueueAfter', () => {
  it('points to the most overdue review other than the one just done', () => {
    const due = many(5)
    const queue = reviewQueueAfter(due, 'e0', ['e0'])
    expect(queue.next?.exercise.id).toBe('e1')
    expect(queue.left).toBe(4)
  })

  it('skips the current review even when it is not the first of the list', () => {
    const queue = reviewQueueAfter(many(3), 'e1', ['e1'])
    expect(queue.next?.exercise.id).toBe('e0')
    expect(queue.left).toBe(2)
  })

  it('counts down the day: after the 20th review there is no next one', () => {
    const done = many(20).map((r) => r.exercise.id)
    const due = [review('e19'), ...many(200).slice(20)]
    expect(reviewQueueAfter(due, 'e19', done)).toEqual({ next: null, left: 0 })
  })

  it('says how many are left in the day, not in the whole backlog', () => {
    const queue = reviewQueueAfter(many(176), 'e0', ['e0'])
    expect(queue.left).toBe(19)
  })

  it('ends when nothing else is due', () => {
    expect(reviewQueueAfter([review('e0')], 'e0', ['e0'])).toEqual({ next: null, left: 0 })
  })
})

describe('reviewed-today cookie', () => {
  it('reads the reviews of this user only', () => {
    expect(parseReviewedToday('u1:e1,e2', 'u1')).toEqual(['e1', 'e2'])
    expect(parseReviewedToday('u1:e1,e2', 'u2')).toEqual([])
  })

  it('treats a missing or malformed cookie as nothing reviewed', () => {
    expect(parseReviewedToday(undefined, 'u1')).toEqual([])
    expect(parseReviewedToday('garbage', 'u1')).toEqual([])
    expect(parseReviewedToday('u1:', 'u1')).toEqual([])
  })

  it('adds a review once, even if the same line is finished twice', () => {
    const once = addReviewedToday(undefined, 'u1', 'e1')
    expect(once).toBe('u1:e1')
    expect(addReviewedToday(once, 'u1', 'e1')).toBe('u1:e1')
    expect(addReviewedToday(once, 'u1', 'e2')).toBe('u1:e1,e2')
  })

  it("starts over for another user instead of mixing the counts", () => {
    expect(addReviewedToday('u1:e1', 'u2', 'e9')).toBe('u2:e9')
  })

  it('writes the cookie from the browser cookie string, expiring at midnight', () => {
    const now = new Date(2026, 11, 14, 23, 0, 0)
    expect(reviewedTodayCookie('theme=dark; reviewed-today=u1:e1', 'u1', 'e2', now)).toBe(
      'reviewed-today=u1%3Ae1%2Ce2; path=/; max-age=3600; samesite=lax',
    )
    expect(reviewedTodayCookie('', 'u1', 'e1', now)).toBe('reviewed-today=u1%3Ae1; path=/; max-age=3600; samesite=lax')
  })

  it('reads an encoded cookie value', () => {
    expect(parseReviewedToday('u1%3Ae1%2Ce2', 'u1')).toEqual(['e1', 'e2'])
  })

  it('expires at the next local midnight', () => {
    expect(secondsUntilMidnight(new Date(2026, 11, 14, 23, 0, 0))).toBe(3600)
    expect(secondsUntilMidnight(new Date(2026, 11, 14, 0, 0, 0))).toBe(86400)
  })
})
