import { describe, expect, it } from 'vitest'
import { buildRepertoire, isStillOwn, type OwnMove, type RepertoireLesson } from '../Repertoire'

const day = (n: number) => new Date(Date.UTC(2026, 11, n))

const lesson = (over: Partial<RepertoireLesson>): RepertoireLesson => ({
  course: 'french',
  startedAt: day(1),
  order: 1,
  lessonId: 'l1',
  moves: [{ before: 'after e4', after: 'after e4 e6', san: 'e6', also: [], main: true }],
  ...over,
})
const own = (over: Partial<OwnMove>): OwnMove => ({ id: 'm1', key: 'after d4', next: 'after d4 d5', san: 'd5', chosenAt: day(5), ...over })

describe('buildRepertoire', () => {
  it('should join the moves of the courses and the ones chosen alone', () => {
    const book = buildRepertoire([lesson({})], [own({})])
    expect(book.get('after e4')).toEqual({ san: 'e6', next: 'after e4 e6', from: 'course', course: 'french', lessonId: 'l1' })
    expect(book.get('after d4')).toEqual({ san: 'd5', next: 'after d4 d5', from: 'own', moveId: 'm1' })
  })

  it('should not take a sideline of the lesson for its answer', () => {
    const sideline = lesson({ moves: [{ before: 'after e4', after: 'x', san: 'e5', also: [], main: false }] })
    expect(buildRepertoire([sideline], []).size).toBe(0)
  })

  it('should let the first lesson of a course speak for it', () => {
    const later = lesson({ order: 2, lessonId: 'l2', moves: [{ before: 'after e4', after: 'y', san: 'c5', also: [], main: true }] })
    expect(buildRepertoire([later, lesson({})], []).get('after e4')).toMatchObject({ san: 'e6', lessonId: 'l1' })
  })

  it('should keep the last answer chosen when two courses, or a course and a move, disagree', () => {
    const caro = lesson({ course: 'caro', startedAt: day(3), lessonId: 'c1', moves: [{ before: 'after e4', after: 'z', san: 'c6', also: [], main: true }] })
    expect(buildRepertoire([caro, lesson({})], []).get('after e4')).toMatchObject({ san: 'c6' })
    const sicilian = own({ key: 'after e4', next: 'w', san: 'c5', chosenAt: day(2) })
    expect(buildRepertoire([lesson({})], [sicilian]).get('after e4')).toMatchObject({ san: 'c5', from: 'own' })
    expect(buildRepertoire([caro, lesson({})], [sicilian]).get('after e4')).toMatchObject({ san: 'c6', from: 'course' })
  })
})

describe('isStillOwn', () => {
  it('should retire the move a course teaches too, whichever came first', () => {
    const same = own({ key: 'after e4', next: 'after e4 e6', san: 'e6', chosenAt: day(20) })
    const book = buildRepertoire([lesson({})], [same])
    expect(book.get('after e4')).toMatchObject({ from: 'course' })
    expect(isStillOwn(same, [], book)).toBe(false)
  })

  it('should keep the one that is the answer', () => {
    expect(isStillOwn(own({}), [], buildRepertoire([lesson({})], [own({})]))).toBe(true)
  })

  it('should put away the one behind a move the student gave up, and only that one', () => {
    const book = buildRepertoire([lesson({})], [own({})])
    expect(isStillOwn(own({}), [{ key: 'after e4', san: 'c5' }], book)).toBe(false)
    expect(isStillOwn(own({}), [{ key: 'after e4', san: 'e6' }], book)).toBe(true)
    // Nothing answers that position any more: nothing says the student gave the move up.
    expect(isStillOwn(own({}), [{ key: 'somewhere else', san: 'c5' }], book)).toBe(true)
  })
})
