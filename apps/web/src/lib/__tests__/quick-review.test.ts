import { describe, expect, it } from 'vitest'
import { QUICK_REVIEW_COOLDOWN_MINUTES } from '@chess-openings/domain'
import type { DueReview } from '@/lib/api-client'
import {
  decideQuickReview,
  parseQuickRun,
  quickReviewQueue,
  quickReviewStart,
  quickRunNext,
  readQuickReviewState,
} from '../quick-review'

function review(id: string): DueReview {
  return {
    nextReview: new Date(2026, 11, 1).toISOString(),
    easinessFactor: 2.5,
    exercise: {
      id,
      title: `Exercise ${id}`,
      cardKind: null,
      lesson: { id: `lesson-${id}`, title: `Lesson ${id}`, order: 1, opening: { name: 'Caro-Kann', slug: 'caro-kann', language: 'pt' } },
    },
  }
}

function memory(): Storage {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    get length() {
      return data.size
    },
  }
}

const now = new Date('2026-12-17T15:00:00Z')
const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000)

describe('quickReviewQueue', () => {
  it('takes the cards of the day that were not reviewed yet, oldest first', () => {
    const queue = quickReviewQueue([review('a'), review('b'), review('c')], ['a'])
    expect(queue.dueToday).toBe(2)
    expect(queue.first?.exercise.id).toBe('b')
  })

  it('is empty without cards due', () => {
    expect(quickReviewQueue([], [])).toEqual({ dueToday: 0, first: null })
  })

  it('stops at the day limit: twenty reviewed today leave nothing for the interlude', () => {
    const due = Array.from({ length: 30 }, (_, i) => review(`e${i}`))
    const done = Array.from({ length: 20 }, (_, i) => `x${i}`)
    expect(quickReviewQueue(due, done).dueToday).toBe(0)
  })
})

describe('decideQuickReview', () => {
  it('shows after the first lesson when cards are due, and counts the same run only once', () => {
    const storage = memory()
    const first = decideQuickReview(storage, 'u1', 'run-1', 5, now)
    expect(first).toEqual({ show: true, size: 3 })
    // A second render of the same run (React may call it twice) answers the same.
    expect(decideQuickReview(storage, 'u1', 'run-1', 5, now)).toEqual({ show: true, size: 3 })
    expect(readQuickReviewState(storage, 'u1').lessonsSinceOffer).toBe(0)
  })

  it('then waits two lessons and the cooldown before the next one', () => {
    const storage = memory()
    decideQuickReview(storage, 'u1', 'run-1', 5, now)
    expect(decideQuickReview(storage, 'u1', 'run-2', 5, later(2)).show).toBe(false)
    expect(decideQuickReview(storage, 'u1', 'run-3', 5, later(4)).show).toBe(false)
    expect(decideQuickReview(storage, 'u1', 'run-4', 5, later(QUICK_REVIEW_COOLDOWN_MINUTES + 1)).show).toBe(true)
  })

  it('never shows without a card due', () => {
    expect(decideQuickReview(memory(), 'u1', 'run-1', 0, now)).toEqual({ show: false, size: 0 })
  })

  it('keeps one state per user on a shared browser', () => {
    const storage = memory()
    decideQuickReview(storage, 'u1', 'run-1', 5, now)
    expect(decideQuickReview(storage, 'u2', 'run-9', 5, later(1)).show).toBe(true)
  })

  it('survives a broken value or no storage at all', () => {
    const storage = memory()
    storage.setItem('quick-review:u1', '{not json')
    expect(readQuickReviewState(storage, 'u1')).toEqual({ lastOfferAt: null, lessonsSinceOffer: 0 })
    expect(decideQuickReview(null, 'u1', 'run-1', 5, now)).toEqual({ show: false, size: 0 })
  })
})

describe('the interlude run', () => {
  it('starts on the first card with the count and the way back in the address', () => {
    const href = quickReviewStart(review('b'), 3, '/lessons/next-one')
    expect(href).toBe('/lessons/lesson-b?exercise=b&relampago=3&volta=%2Flessons%2Fnext-one')
  })

  it('reads the count (1 to 3) and only an internal way back', () => {
    expect(parseQuickRun({ relampago: '2', volta: '/lessons/x' })).toEqual({ left: 2, back: '/lessons/x' })
    expect(parseQuickRun({ relampago: '9', volta: '/lessons/x' })).toEqual({ left: 3, back: '/lessons/x' })
    expect(parseQuickRun({ relampago: '1', volta: 'https://evil.example' })).toEqual({ left: 1, back: '/painel' })
    expect(parseQuickRun({ relampago: 'abc' })).toBeNull()
    expect(parseQuickRun({})).toBeNull()
  })

  it('goes on to the next card while the interlude lasts, then back where the student was', () => {
    const run = { left: 3, back: '/lessons/next-one' }
    expect(quickRunNext(run, review('c'))).toEqual({
      url: '/lessons/lesson-c?exercise=c&relampago=2&volta=%2Flessons%2Fnext-one',
      left: 2,
    })
    expect(quickRunNext({ left: 1, back: '/lessons/next-one' }, review('c'))).toEqual({ url: '/lessons/next-one', left: 0 })
    expect(quickRunNext(run, null)).toEqual({ url: '/lessons/next-one', left: 0 })
  })
})
