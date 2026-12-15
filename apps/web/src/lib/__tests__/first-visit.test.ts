import { describe, expect, it } from 'vitest'
import { firstLessonHref, isGuidedVisit } from '@/lib/first-visit'

const course = (lessons: { id: string; order: number }[]) => ({ lessons })

describe('firstLessonHref', () => {
  it('opens the course lesson with the lowest order, guided', () => {
    expect(firstLessonHref(course([{ id: 'b', order: 2 }, { id: 'a', order: 1 }]))).toBe('/lessons/a?primeira=1')
  })

  it('has nowhere to go without a course or without lessons', () => {
    expect(firstLessonHref(null)).toBeUndefined()
    expect(firstLessonHref(course([]))).toBeUndefined()
  })
})

describe('isGuidedVisit', () => {
  it('guides the lesson the landing opened', () => {
    expect(isGuidedVisit({ primeira: '1' })).toBe(true)
  })

  it('does not guide an ordinary visit', () => {
    expect(isGuidedVisit({})).toBe(false)
    expect(isGuidedVisit({ primeira: 'sim' })).toBe(false)
  })

  it('never guides a review or a card, which are recall', () => {
    expect(isGuidedVisit({ primeira: '1', exercise: 'ex1' })).toBe(false)
  })
})
