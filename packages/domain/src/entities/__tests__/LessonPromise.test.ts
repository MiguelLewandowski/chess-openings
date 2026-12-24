import { describe, it, expect } from 'vitest'
import { LESSON_PROMISE_MAX_LENGTH, readLessonPromise } from '../LessonPromise'

describe('readLessonPromise', () => {
  it('should tell a file that says nothing from one that says there is none', () => {
    expect(readLessonPromise(undefined)).toBeUndefined()
    expect(readLessonPromise('  ')).toBeNull()
  })

  it('should accept up to the limit and refuse one letter more', () => {
    const longest = 'a'.repeat(LESSON_PROMISE_MAX_LENGTH)
    expect(readLessonPromise(` ${longest} `)).toBe(longest)
    expect(() => readLessonPromise(`${longest}a`)).toThrow('91 letras (o limite é 90)')
  })
})
