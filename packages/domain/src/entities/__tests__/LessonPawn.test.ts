import { describe, it, expect } from 'vitest'
import { countPawns, pawnState, squareAfter, toPawnRank, walkPawn, type PawnRank } from '../LessonPawn'
import { studyDayStart } from '../StudyDay'
import { schedulePractice, type PractisedState } from '../UserProgress'

const now = new Date('2026-12-24T15:00:00-03:00')
const due = (interval: number): PractisedState => ({ easinessFactor: 2.5, interval, repetitions: 2, nextReview: studyDayStart(now), practicedAt: studyDayStart(now, -interval), leftBookAt: null })
const notYet = (interval: number): PractisedState => ({ ...due(interval), nextReview: studyDayStart(now, 1), practicedAt: studyDayStart(now, 1 - interval) })
// A game that left the book brings the line back: its interval stays, only the date changes.
const broughtBack = (interval: number, days: number): PractisedState => ({ ...due(interval), practicedAt: studyDayStart(now, -days), leftBookAt: studyDayStart(now, -1) })
const run = (quality: number, before: PractisedState | null, revealedMoves = 0) => ({ quality, revealedMoves, before })

describe('walkPawn', () => {
  it.each<[string, PawnRank, ReturnType<typeof run>, PawnRank]>([
    ['leaves home and jumps to the fifth on a clean first run', 2, run(5, null), 5],
    ['stops at the fourth when a move was shown', 2, run(3, null, 1), 4],
    ['stops at the fourth when the first run went badly', 2, run(1, null), 4],
    ['reaches the fifth on the same day, once played with no help', 4, run(5, notYet(1)), 5],
    ['does not walk twice on the same day', 5, run(5, notYet(1)), 5],
    ['walks the next day, one mistake allowed', 5, run(4, due(1)), 6],
    ['walks a week later', 6, run(5, due(6)), 7],
    ['needs two weeks to become a queen', 7, run(5, due(10)), 7],
    ['becomes a queen after 16 days', 7, run(3, due(16)), 8],
    ['becomes a queen after 13 days, the third interval of a line always graded 3', 7, run(3, due(13)), 8],
    ['stays where it is when the line was forgotten', 7, run(1, due(16)), 7],
    ['stays where it is when a move was shown, even with a passing grade', 6, run(3, due(6), 1), 6],
    ['is still a queen when the line was forgotten', 8, run(0, due(45)), 8],
    ['does not become a queen the day after a practice, when a game brought the line back', 7, run(5, broughtBack(16, 1)), 7],
    ['becomes a queen on a line brought back after two weeks away', 7, run(5, broughtBack(30, 14)), 8],
    ['loses nothing for the extra training five days before', 7, run(5, { ...due(16), practicedAt: studyDayStart(now, -5) }), 8],
    ['gains nothing from a late review: the interval was too short', 7, run(5, { ...due(10), practicedAt: studyDayStart(now, -40) }), 7],
    ['walks one square only, however long the line was away', 5, run(5, due(40)), 6],
  ])('%s', (_name, rank, attempt, expected) => {
    expect(walkPawn(rank, attempt, now)).toBe(expected)
  })

  // Learned at 23h50, redone at 0h10: it is another day on the calendar and not a review.
  it('should not take a run ten minutes after midnight for the next day', () => {
    const learned = new Date('2026-12-24T23:50:00-03:00')
    const before = { ...schedulePractice(null, 5, learned).sm2Result, practicedAt: learned, leftBookAt: null }

    expect(walkPawn(5, run(5, before), new Date('2026-12-25T00:10:00-03:00'))).toBe(5)
    expect(walkPawn(5, run(5, before), new Date('2026-12-25T08:00:00-03:00'))).toBe(6)
  })

  // Every review on its day, always the same grade: how long the road is.
  it.each([
    [5, [0, 1, 7, 23]],
    [4, [0, 1, 7, 22]],
    [3, [0, 1, 7, 20]],
  ])('should become a queen in four runs with grade %i', (quality, days) => {
    let rank: PawnRank = 2
    let state: PractisedState | null = null
    let at = new Date('2026-12-01T15:00:00-03:00')
    const first = at
    const seen: number[] = []
    while (rank !== 8) {
      rank = walkPawn(rank, run(quality, state), at)
      state = { ...schedulePractice(state, quality, at).sm2Result, practicedAt: at, leftBookAt: null }
      seen.push(Math.round((at.getTime() - first.getTime()) / 86_400_000))
      at = new Date(state.nextReview.getTime() + 15 * 3_600_000)
    }
    expect(seen).toEqual(days)
  })
})

describe('pawnState', () => {
  it('should light the square ahead when remembering today makes it walk', () => {
    expect(pawnState(5, 1, true)).toEqual({ rank: 5, due: true, litSquare: 6, canWalk: true })
    expect(pawnState(4, 1, true)).toMatchObject({ litSquare: 5, canWalk: true })
  })

  it('should light its own square when the review only holds it there', () => {
    expect(pawnState(8, 45, true)).toMatchObject({ litSquare: 8, canWalk: false })
    // Forgotten on the seventh: the line comes back tomorrow, which proves no two weeks.
    expect(pawnState(7, 1, true)).toMatchObject({ litSquare: 7, canWalk: false })
  })

  it('should light nothing before the day, nor at home', () => {
    expect(pawnState(6, 6, false)).toMatchObject({ litSquare: null, canWalk: false })
    expect(pawnState(2, 0, true)).toMatchObject({ litSquare: null, canWalk: false })
  })
})

describe('squareAfter', () => {
  it('should agree with the walk of a remembered review', () => {
    for (const rank of [4, 5, 6, 7, 8] as const) {
      for (const interval of [1, 5, 6, 12, 13, 45]) expect(squareAfter(rank, interval)).toBe(walkPawn(rank, run(5, due(interval)), now))
    }
  })
})

describe('countPawns', () => {
  it('should tell the queens from the ones on the way and leave the ones at home out', () => {
    const pawns = [pawnState(8, 45, true), pawnState(6, 6, true), pawnState(5, 1, false), pawnState(2, 0, false)]
    expect(countPawns(pawns)).toEqual({ queens: 1, onTheWay: 2, canWalk: 1 })
  })
})

describe('toPawnRank', () => {
  it('should read any stored number as a square of the board', () => {
    expect([0, 2, 3, 4, 5, 6, 7, 8, 9].map(toPawnRank)).toEqual([2, 2, 2, 4, 5, 6, 7, 8, 8])
  })
})
