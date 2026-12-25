import { describe, expect, it } from 'vitest'
import { isPlayedOnce, LESSON_PARTS, readLessonPart, writeLessonPart } from '../LessonPart'

describe('isPlayedOnce', () => {
  it('asks only the lines of an opening from memory', () => {
    expect(LESSON_PARTS.filter((part) => !isPlayedOnce({ isTutorial: false, part }))).toEqual(['LINES'])
    expect(isPlayedOnce({ isTutorial: false })).toBe(false)
    expect(LESSON_PARTS.every((part) => isPlayedOnce({ isTutorial: true, part }))).toBe(true)
  })
})

describe('[Part]', () => {
  it('reads what it writes', () => {
    expect(LESSON_PARTS.map((part) => readLessonPart(writeLessonPart(part)))).toEqual(LESSON_PARTS)
    expect(readLessonPart(' Games ')).toBe('GAMES')
    expect(readLessonPart(undefined)).toBeUndefined()
    expect(readLessonPart('')).toBeUndefined()
  })

  it('refuses a part that does not exist', () => {
    expect(() => readLessonPart('opening')).toThrow('[Part "opening"] não existe. Use: start, lines, middlegame, endgames, games')
  })
})
