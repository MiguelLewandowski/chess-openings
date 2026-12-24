import { describe, it, expect } from 'vitest'
import { canOpenLesson, courseKeyOf, freeSampleLessonIds, DEFAULT_FREE_LESSON_COUNT } from '../CourseAccess'

// Lessons listed out of order on purpose: the sample follows `order`, not the array.
const LESSONS = [
  { id: 'l3', order: 3 },
  { id: 'l1', order: 1 },
  { id: 'l4', order: 4 },
  { id: 'l2', order: 2 },
]

describe('courseKeyOf', () => {
  it('uses the family, so one access covers every path of an opening', () => {
    expect(courseKeyOf({ slug: 'abertura-do-bispo-tatico', family: 'abertura-do-bispo' })).toBe('abertura-do-bispo')
  })

  it('uses the slug of an opening without paths', () => {
    expect(courseKeyOf({ slug: 'defesa-francesa', family: null })).toBe('defesa-francesa')
  })
})

describe('freeSampleLessonIds', () => {
  it('takes the first lessons by order', () => {
    expect(freeSampleLessonIds(LESSONS, 2)).toEqual(['l1', 'l2'])
  })

  it('has no sample when the count is zero', () => {
    expect(freeSampleLessonIds(LESSONS, 0)).toEqual([])
  })

  it('samples two lessons by default', () => {
    expect(DEFAULT_FREE_LESSON_COUNT).toBe(2)
  })
})

describe('canOpenLesson', () => {
  const paid = { status: 'PUBLISHED' as const, accessMode: 'PAID' as const, freeLessonCount: 2, lessons: LESSONS }

  it('opens every lesson of a free course, even without access', () => {
    expect(canOpenLesson({ ...paid, accessMode: 'FREE', lessonId: 'l4', hasAccess: false })).toBe(true)
  })

  it('opens a lesson of the free sample of a paid course', () => {
    expect(canOpenLesson({ ...paid, lessonId: 'l2', hasAccess: false })).toBe(true)
  })

  it('locks a paid lesson past the sample for someone without access', () => {
    expect(canOpenLesson({ ...paid, lessonId: 'l3', hasAccess: false })).toBe(false)
  })

  it('opens every lesson of a paid course for someone with access', () => {
    expect(canOpenLesson({ ...paid, lessonId: 'l4', hasAccess: true })).toBe(true)
  })

  it('opens nothing of a draft without access, not even the sample or a free course', () => {
    expect(canOpenLesson({ ...paid, status: 'DRAFT', lessonId: 'l1', hasAccess: false })).toBe(false)
    expect(canOpenLesson({ ...paid, status: 'DRAFT', accessMode: 'FREE', lessonId: 'l1', hasAccess: false })).toBe(false)
  })

  it('opens every lesson of a draft for whoever holds an access', () => {
    expect(canOpenLesson({ ...paid, status: 'DRAFT', lessonId: 'l4', hasAccess: true })).toBe(true)
  })
})
