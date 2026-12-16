import { describe, it, expect } from 'vitest'
import {
  GAME_MISTAKE_QUALITY,
  MISTAKES_PER_GAME,
  MISTAKES_PER_IMPORT,
  gameMistakeXp,
  isGameMistakeKind,
  isMistakeCandidate,
  judgeMistake,
  pickMistakes,
  winChance,
} from '../GameMistake'
import { PUZZLE_HINT_XP, PUZZLE_SOLVED_XP } from '../PuzzleRating'

describe('winChance', () => {
  it('should sit at 50 for an equal position and follow the Lichess curve', () => {
    expect(winChance({ cp: 0 })).toBe(50)
    // Two pawns down from equality costs about 18 points.
    expect(winChance({ cp: -200 })).toBeCloseTo(32.4, 1)
    expect(winChance({ cp: 5000 })).toBe(winChance({ cp: 1000 }))
  })

  it('should read a mate as decided', () => {
    expect(winChance({ mate: 3 })).toBe(100)
    expect(winChance({ mate: -1 })).toBe(0)
  })
})

describe('judgeMistake', () => {
  it('should keep a big drop with one clear better move', () => {
    expect(judgeMistake({ before: 50, played: 20, best: 52, second: 30 })).toBe('trainable')
  })

  it('should drop a small loss', () => {
    expect(judgeMistake({ before: 50, played: 42, best: 52, second: 30 })).toBe('small')
  })

  it('should drop a position that was already lost', () => {
    expect(judgeMistake({ before: 5, played: 0, best: 6, second: 1 })).toBe('already-lost')
  })

  it('should drop a card with two good answers or a single legal move', () => {
    expect(judgeMistake({ before: 50, played: 20, best: 52, second: 48 })).toBe('no-clear-answer')
    expect(judgeMistake({ before: 50, played: 20, best: 52, second: null })).toBe('no-clear-answer')
  })

  it('should keep a missed mate even when another move mates too (the board takes both)', () => {
    expect(judgeMistake({ before: 100, played: 50, best: 100, second: 100, bestMatesNow: true })).toBe('trainable')
  })

  it('should not count a known bad move twice: a hung piece around equality is about two pawns', () => {
    const before = winChance({ cp: 20 })
    const played = winChance({ cp: -180 })
    expect(isMistakeCandidate(before, played)).toBe(true)
    expect(isMistakeCandidate(before, winChance({ cp: -60 }))).toBe(false)
  })
})

describe('pickMistakes', () => {
  it('should keep the biggest drops, a few per game', () => {
    const found = [
      { gameId: 'a', ply: 10, drop: 20 },
      { gameId: 'a', ply: 12, drop: 40 },
      { gameId: 'a', ply: 14, drop: 30 },
      { gameId: 'b', ply: 3, drop: 25 },
    ]
    const picked = pickMistakes(found)
    expect(picked.filter((m) => m.gameId === 'a')).toHaveLength(MISTAKES_PER_GAME)
    expect(picked.map((m) => `${m.gameId}${m.ply}`)).toEqual(['a12', 'a14', 'b3'])
  })

  it('should stop at the import limit', () => {
    const found = Array.from({ length: 60 }, (_, i) => ({ gameId: `g${i}`, ply: 1, drop: i }))
    expect(pickMistakes(found)).toHaveLength(MISTAKES_PER_IMPORT)
  })
})

describe('gameMistakeXp and quality', () => {
  it('should pay like a puzzle, only when the card is due', () => {
    expect(gameMistakeXp('solved', true)).toBe(PUZZLE_SOLVED_XP)
    expect(gameMistakeXp('solved-with-hint', true)).toBe(PUZZLE_HINT_XP)
    expect(gameMistakeXp('failed', true)).toBe(0)
    expect(gameMistakeXp('solved', false)).toBe(0)
  })

  it('should bring a missed card back tomorrow (quality under 3)', () => {
    expect(GAME_MISTAKE_QUALITY.failed).toBeLessThan(3)
    expect(GAME_MISTAKE_QUALITY.solved).toBe(5)
  })

  it('should know the kinds the board rules name', () => {
    expect(isGameMistakeKind('hung-piece')).toBe(true)
    expect(isGameMistakeKind('blunder')).toBe(false)
  })
})
