import { describe, expect, it } from 'vitest'
import { gameWarnings, warnsOfStalemate } from '../GameWarnings'

const after = (games: number, lossesInARow = 0) => ({ games, lossesInARow })
const SILENT = { mate: null, danger: null }

describe('gameWarnings', () => {
  it('points at everything in games 1 and 2', () => {
    for (const games of [0, 1]) {
      expect(gameWarnings(after(games), 'bento')).toEqual({ mate: 'piece', danger: { pieces: 'all', pointed: true, most: null } })
    }
  })

  it('only says it in games 3 to 6', () => {
    for (const games of [2, 5]) {
      expect(gameWarnings(after(games), 'bento')).toEqual({ mate: 'sentence', danger: { pieces: 'all', pointed: false, most: 3 } })
    }
  })

  it('keeps to the rook, the queen and a mate already missed in games 7 to 10', () => {
    for (const games of [6, 9]) {
      expect(gameWarnings(after(games), 'bento')).toEqual({ mate: 'after-miss', danger: { pieces: 'heavy', pointed: false, most: 3 } })
    }
  })

  it('is silent from game 11 on', () => {
    expect(gameWarnings(after(10), 'bento')).toEqual(SILENT)
    expect(gameWarnings(after(300), 'bento')).toEqual(SILENT)
  })

  it('goes back one step after two losses in a row, and only then', () => {
    expect(gameWarnings(after(10, 1), 'bento')).toEqual(SILENT)
    expect(gameWarnings(after(10, 2), 'bento')).toEqual(gameWarnings(after(9), 'bento'))
    expect(gameWarnings(after(7, 2), 'bento')).toEqual(gameWarnings(after(5), 'bento'))
    expect(gameWarnings(after(3, 3), 'bento')).toEqual(gameWarnings(after(0), 'bento'))
    expect(gameWarnings(after(1, 2), 'bento')).toEqual(gameWarnings(after(0), 'bento'))
  })

  it('is silent past Bento, unless the student asks for it', () => {
    expect(gameWarnings(null, 'bento')).toEqual(SILENT)
    expect(gameWarnings(null, 'always')).toEqual(gameWarnings(after(4), 'bento'))
  })

  it('never fades for who asked for it always, and never speaks for who turned it off', () => {
    expect(gameWarnings(after(50), 'always')).toEqual(gameWarnings(after(4), 'bento'))
    expect(gameWarnings(after(0), 'always')).toEqual(gameWarnings(after(0), 'bento'))
    expect(gameWarnings(after(0), 'never')).toEqual(SILENT)
  })
})

describe('warnsOfStalemate', () => {
  it('leaves after three games won without it, whatever the number of games', () => {
    expect(warnsOfStalemate(after(40), 'bento', 2)).toBe(true)
    expect(warnsOfStalemate(after(4), 'bento', 3)).toBe(false)
  })

  it('comes back after two losses in a row', () => {
    expect(warnsOfStalemate(after(9, 1), 'bento', 3)).toBe(false)
    expect(warnsOfStalemate(after(9, 2), 'bento', 3)).toBe(true)
  })

  it('follows the setting', () => {
    expect(warnsOfStalemate(null, 'bento', 0)).toBe(false)
    expect(warnsOfStalemate(null, 'always', 9)).toBe(true)
    expect(warnsOfStalemate(after(0), 'never', 0)).toBe(false)
  })
})
