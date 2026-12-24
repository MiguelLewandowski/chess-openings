import { describe, expect, it } from 'vitest'
import { deskReason, type DeskCandidate } from '../desk-reason'

const book = (over: Partial<DeskCandidate> = {}): DeskCandidate => ({ isTutorial: false, startFen: null, side: 'white', done: 0, total: 15, ...over })
const tutorial = (done: number) => book({ isTutorial: true, side: null, done, total: 10 })

describe('deskReason', () => {
  it('is the book being read before anything else', () => {
    expect(deskReason(book(), [book()], true)).toBe('reading')
  })

  it('tells the very first book from the next one of a beginner', () => {
    expect(deskReason(tutorial(0), [tutorial(0), book()], false)).toBe('first')
    expect(deskReason(tutorial(0), [tutorial(10), tutorial(0), book()], false)).toBe('tutorial')
  })

  it('offers a first opening to who only did the tutorials, and a next book to who finished a course', () => {
    expect(deskReason(book(), [tutorial(10), book()], false)).toBe('opening')
    expect(deskReason(book(), [book({ done: 15 }), book()], false)).toBe('next')
  })
})
