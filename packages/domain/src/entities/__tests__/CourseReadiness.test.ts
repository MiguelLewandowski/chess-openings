import { describe, expect, it } from 'vitest'
import { readinessWithCourse } from '../CourseReadiness'
import { positionKey } from '../GameStart'
import { STARTING_FEN } from '../LessonBranch'
import type { PositionFrequency } from '../RepertoireGap'

// Two move orders that meet in the same position.
const SAME: Record<string, string> = { '': positionKey(STARTING_FEN), 'd4 Nf6 Bf4 d5': 'd4 d5 Bf4 Nf6', 'd4 e6 Bf4 d5': 'd4 d5 Bf4 e6' }
const key = (line: string) => SAME[line] ?? line

const counted = (line: string, shares: Record<string, number>): [string, PositionFrequency] => [
  key(line),
  { key: key(line), games: 10_000, cost: null, moves: Object.entries(shares).map(([san, share]) => ({ san, games: share * 10_000, next: key(`${line} ${san}`) })) },
]
// Lichess up to 1000, read on 25/12/2026: three moves of the student's are looked at.
const frequencies = new Map([
  counted('d4', { d5: 0.5539, e5: 0.0941, e6: 0.0928, Nf6: 0.0689, Nc6: 0.0475 }),
  counted('d4 d5 Bf4', { Nc6: 0.382, Nf6: 0.175, e6: 0.1397, Bf5: 0.1181, f6: 0.0411 }),
  counted('d4 Nf6 Bf4', { g6: 0.2368, d5: 0.2107, d6: 0.1779, Nc6: 0.1567 }),
  counted('d4 e6 Bf4', { d5: 0.2367, Qf6: 0.1052, c5: 0.05 }),
  counted('d4 e5 dxe5', { Nc6: 0.2886, Bc5: 0.1718 }),
  counted('e4', { e5: 0.6248, d5: 0.1128, c5: 0.0494 }),
  counted('e4 e5 Bc4', { Nf6: 0.3388, Nc6: 0.1848, Bc5: 0.1403, d6: 0.0675, Qh4: 0.0537 }),
])

const course = (name: string, lines: string[]) =>
  lines.map((line, order) => ({
    course: name,
    lessonId: `${name} ${order}`,
    order,
    moves: line.split(' ').flatMap((san, ply, all) => {
      const before = all.slice(0, ply).join(' ')
      return ply % 2 === 0 ? [{ before: key(before), after: key(`${before} ${san}`.trim()), san, also: [], main: true }] : []
    }),
  }))
const london = course('london', [
  'd4 d5 Bf4 Nc6 e3', 'd4 d5 Bf4 Nf6 e3', 'd4 d5 Bf4 e6 e3', 'd4 d5 Bf4 Bf5 e3',
  'd4 Nf6 Bf4 g6 e3', 'd4 Nf6 Bf4 d6 e3', 'd4 e6 Bf4 c5 e3', 'd4 e5 dxe5 Nc6 Nf3',
])
const bishop = course('bishop', ['e4 e5 Bc4 Nf6 d3', 'e4 e5 Bc4 Nc6 Nf3', 'e4 e5 Bc4 Bc5 Nf3', 'e4 e5 Bc4 d6 Nf3'])
const white = { color: 'white', band: 'UP_TO_1000', frequencies } as const

describe('readinessWithCourse', () => {
  it('should match the London worked out by hand', () => {
    // 1...d5   0.5539 x (0.3820 + 0.1750 + 0.1397 + 0.1181) = 0.5539 x 0.8148 = 0.4513
    // 1...Nf6  0.0689 x (0.2368 + 0.2107 + 0.1779)          = 0.0689 x 0.6254 = 0.0431
    // 1...e6   0.0928 x (0.2367 + 0.0500)                   = 0.0928 x 0.2867 = 0.0266
    // 1...e5   0.0941 x 0.2886                                                = 0.0272
    // 0.5482 x 20 = 10.96: ten whole opponents.
    expect(readinessWithCourse({ ...white, course: london })).toEqual({ now: 0, withCourse: 10 })
  })

  it("should match the Bishop's Opening worked out by hand", () => {
    // 0.6248 x (0.3388 + 0.1848 + 0.1403 + 0.0675) = 0.6248 x 0.7314 = 0.4570; x 20 = 9.14.
    expect(readinessWithCourse({ ...white, course: bishop })).toEqual({ now: 0, withCourse: 9 })
  })

  it('should count what the student already answers, and only what the course adds to it', () => {
    const startedAt = new Date('2026-12-01')
    // 1.d4 d5 alone: 0.4513 x 20 = 9.03.
    const lessons = london.slice(0, 4).map((lesson) => ({ ...lesson, startedAt }))
    expect(readinessWithCourse({ ...white, course: london, lessons })).toEqual({ now: 9, withCourse: 10 })
  })

  it('should let the course replace another first move', () => {
    const lessons = london.map((lesson) => ({ ...lesson, startedAt: new Date('2026-12-01') }))
    expect(readinessWithCourse({ ...white, course: bishop, lessons })).toEqual({ now: 10, withCourse: 9 })
  })
})
