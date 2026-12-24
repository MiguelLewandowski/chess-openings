import { describe, expect, it } from 'vitest'
import {
  NO_QUICK_REVIEW_YET,
  QUICK_REVIEW_COOLDOWN_MINUTES,
  QUICK_REVIEW_MAX_CARDS,
  quickReviewCards,
  quickReviewOffer,
  quickReviewOffered,
  quickReviewLessonFinished,
  type QuickReviewState,
} from '../QuickReview'

const now = new Date('2026-12-17T15:00:00Z')
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString()

describe('quickReviewCards', () => {
  const size = (moves: number) => moves

  it('takes the shortest cards first, three at most', () => {
    expect(quickReviewCards([7, 2, 6, 2, 2, 2], size)).toEqual([2, 2, 2])
  })

  it('stops before the interlude gets long: a trap and a line, or a single line', () => {
    expect(quickReviewCards([13, 7, 2], size)).toEqual([2, 7])
    expect(quickReviewCards([7, 6, 8], size)).toEqual([6])
  })

  it('offers nothing when only long lines are due', () => {
    expect(quickReviewCards([13, 11], size)).toEqual([])
    expect(quickReviewCards([], size)).toEqual([])
  })

  it('keeps the most overdue first among cards of the same length', () => {
    const cards = [{ id: 'old', moves: 2 }, { id: 'new', moves: 2 }]
    expect(quickReviewCards(cards, (c) => c.moves).map((c) => c.id)).toEqual(['old', 'new'])
  })
})

describe('quickReviewOffer', () => {
  it('never shows without a card due today', () => {
    const state: QuickReviewState = { lastOfferAt: null, lessonsSinceOffer: 5 }
    expect(quickReviewOffer({ dueToday: 0, state, now })).toEqual({ show: false, size: 0 })
  })

  it('shows after the first lesson finished when nothing was offered yet', () => {
    const state = quickReviewLessonFinished(NO_QUICK_REVIEW_YET)
    expect(quickReviewOffer({ dueToday: 7, state, now })).toEqual({ show: true, size: QUICK_REVIEW_MAX_CARDS })
  })

  it('does not show before any lesson was finished', () => {
    expect(quickReviewOffer({ dueToday: 7, state: NO_QUICK_REVIEW_YET, now }).show).toBe(false)
  })

  it('offers only as many cards as are due, from one to three', () => {
    const state = quickReviewLessonFinished(NO_QUICK_REVIEW_YET)
    expect(quickReviewOffer({ dueToday: 1, state, now })).toEqual({ show: true, size: 1 })
    expect(quickReviewOffer({ dueToday: 2, state, now })).toEqual({ show: true, size: 2 })
    expect(quickReviewOffer({ dueToday: 40, state, now }).size).toBe(3)
  })

  it('waits two lessons in a row after an offer before the next one', () => {
    const offered = quickReviewOffered(NO_QUICK_REVIEW_YET, minutesAgo(60))
    const one = quickReviewLessonFinished(offered)
    expect(quickReviewOffer({ dueToday: 5, state: one, now }).show).toBe(false)
    const two = quickReviewLessonFinished(one)
    expect(quickReviewOffer({ dueToday: 5, state: two, now }).show).toBe(true)
  })

  it('shows at most one interlude every cooldown, however many lessons were finished', () => {
    const state: QuickReviewState = { lastOfferAt: minutesAgo(QUICK_REVIEW_COOLDOWN_MINUTES - 1), lessonsSinceOffer: 6 }
    expect(quickReviewOffer({ dueToday: 5, state, now }).show).toBe(false)
    const later: QuickReviewState = { lastOfferAt: minutesAgo(QUICK_REVIEW_COOLDOWN_MINUTES), lessonsSinceOffer: 6 }
    expect(quickReviewOffer({ dueToday: 5, state: later, now }).show).toBe(true)
  })

  it('treats a skip like a play: both start the cooldown and the lesson count again', () => {
    const state = quickReviewOffered({ lastOfferAt: null, lessonsSinceOffer: 3 }, now.toISOString())
    expect(state).toEqual({ lastOfferAt: now.toISOString(), lessonsSinceOffer: 0 })
  })

  it('does not trust a broken date: an unreadable or future offer time does not block forever', () => {
    const garbled: QuickReviewState = { lastOfferAt: 'ontem', lessonsSinceOffer: 2 }
    expect(quickReviewOffer({ dueToday: 5, state: garbled, now }).show).toBe(true)
    const future: QuickReviewState = { lastOfferAt: new Date(now.getTime() + 86_400_000).toISOString(), lessonsSinceOffer: 2 }
    expect(quickReviewOffer({ dueToday: 5, state: future, now }).show).toBe(true)
  })
})
