import { describe, it, expect } from 'vitest'
import {
  PUZZLE_DAILY_XP_CAP,
  PUZZLE_MIN_SOLVE_MS,
  RUSH_DAILY_XP_CAP,
  RUSH_GRACE_MS,
  capPuzzleXp,
  judgePuzzleAnswer,
  judgeRushFinish,
  puzzleXpToday,
} from '../PuzzleLimits'
import { RUSH_DURATION_MS } from '../PuzzleRush'

const now = new Date('2026-12-16T15:00:00Z')
const ago = (ms: number) => new Date(now.getTime() - ms)

describe('judgePuzzleAnswer', () => {
  it('should accept an answer to a puzzle served a few seconds ago', () => {
    expect(judgePuzzleAnswer(ago(10_000), now)).toBe('ok')
  })

  it('should refuse a puzzle the API never served to the student', () => {
    expect(judgePuzzleAnswer(null, now)).toBe('not-served')
  })

  it('should refuse an answer faster than the board can even play the line', () => {
    expect(judgePuzzleAnswer(ago(PUZZLE_MIN_SOLVE_MS - 1), now)).toBe('too-fast')
  })
})

describe('puzzleXpToday', () => {
  it('should sum the puzzle XP of the Brasília day, apart for the quick mode', () => {
    const entries = [
      { at: ago(60_000), xp: 3, rush: false },
      { at: ago(120_000), xp: 5, rush: true },
      // Yesterday in Brasília.
      { at: new Date('2026-12-15T12:00:00Z'), xp: 30, rush: false },
    ]
    expect(puzzleXpToday(entries, now)).toEqual({ total: 8, rush: 5 })
  })
})

describe('capPuzzleXp', () => {
  it('should pay in full under the daily cap', () => {
    expect(capPuzzleXp(3, { total: 10, rush: 0 })).toBe(3)
  })

  it('should pay only what is left of the daily cap, then nothing', () => {
    expect(capPuzzleXp(3, { total: PUZZLE_DAILY_XP_CAP - 1, rush: 0 })).toBe(1)
    expect(capPuzzleXp(3, { total: PUZZLE_DAILY_XP_CAP, rush: 0 })).toBe(0)
  })

  it('should hold the quick mode to its own smaller cap inside the puzzle cap', () => {
    expect(capPuzzleXp(10, { total: 4, rush: 4 }, true)).toBe(RUSH_DAILY_XP_CAP - 4)
    expect(capPuzzleXp(10, { total: PUZZLE_DAILY_XP_CAP - 2, rush: 0 }, true)).toBe(2)
  })
})

describe('judgeRushFinish', () => {
  const run = { startedAt: ago(RUSH_DURATION_MS), served: 30, finished: false }

  it('should close a run inside its 3 minutes and the grace, with a possible score', () => {
    expect(judgeRushFinish(run, 12, now)).toBe('ok')
  })

  it('should refuse a run already closed', () => {
    expect(judgeRushFinish({ ...run, finished: true }, 12, now)).toBe('closed')
  })

  it('should refuse a run closed long after its clock ran out', () => {
    expect(judgeRushFinish({ ...run, startedAt: ago(RUSH_DURATION_MS + RUSH_GRACE_MS + 1) }, 12, now)).toBe('expired')
  })

  it('should refuse more points than puzzles served', () => {
    expect(judgeRushFinish(run, 31, now)).toBe('too-many')
  })
})
