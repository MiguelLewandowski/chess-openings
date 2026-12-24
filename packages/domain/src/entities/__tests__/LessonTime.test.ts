import { describe, expect, it } from 'vitest'
import { minutesPerLesson } from '../LessonTime'

describe('minutesPerLesson', () => {
  it('should agree with the trail on a lesson of the tutorials (3 minutes)', () => {
    expect(minutesPerLesson({ words: 2040, moves: 170, lessons: 20 })).toBe(3)
  })

  it('should grow with what there is to read and to play', () => {
    expect(minutesPerLesson({ words: 6000, moves: 420, lessons: 10 })).toBe(9)
  })

  it('should say nothing of a course without lessons', () => {
    expect(minutesPerLesson({ words: 0, moves: 0, lessons: 0 })).toBeNull()
  })
})
