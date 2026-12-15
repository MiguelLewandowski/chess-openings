import { describe, expect, it } from 'vitest'
import { firstLessonPath, guidedPath, isGuidedVisit } from '@/lib/first-visit'

const course = (lessons: { id: string; order: number }[]) => ({ lessons })

describe('firstLessonPath', () => {
  it('opens the course lesson with the lowest order', () => {
    expect(firstLessonPath(course([{ id: 'b', order: 2 }, { id: 'a', order: 1 }]))).toBe('/lessons/a')
  })

  it('has nowhere to go without a course or without lessons', () => {
    expect(firstLessonPath(null)).toBeUndefined()
    expect(firstLessonPath(course([]))).toBeUndefined()
  })
})

describe('guidedPath', () => {
  it('marks a lesson as the first one of a first visit', () => {
    expect(guidedPath('/lessons/a')).toBe('/lessons/a?primeira=1')
  })

  it('leaves any other page as it is', () => {
    expect(guidedPath('/painel')).toBe('/painel')
    expect(guidedPath('/openings/abertura-do-bispo')).toBe('/openings/abertura-do-bispo')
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
