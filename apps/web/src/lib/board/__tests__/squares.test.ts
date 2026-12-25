import { describe, expect, it } from 'vitest'
import { cellOf, centreOf, squareAt, squareBeside, squareUnder, type Side, type Square } from '../squares'

const SIDES: Side[] = ['white', 'black']

describe('squares of the board', () => {
  it('puts a1 at the bottom left for White and at the top right for Black', () => {
    expect(cellOf('a1', 'white')).toEqual({ column: 0, row: 7 })
    expect(cellOf('a1', 'black')).toEqual({ column: 7, row: 0 })
    expect(squareAt(0, 0, 'white')).toBe('a8')
    expect(squareAt(0, 0, 'black')).toBe('h1')
  })

  it.each(SIDES)('%s: every square leads to its cell and back', (side) => {
    const seen = new Set<string>()
    for (let row = 0; row < 8; row++) {
      for (let column = 0; column < 8; column++) {
        const square = squareAt(column, row, side)!
        expect(cellOf(square, side)).toEqual({ column, row })
        seen.add(square)
      }
    }
    expect(seen.size).toBe(64)
  })

  it.each(SIDES)('%s: the centre of a square, on the screen, is that square', (side) => {
    const board = { left: 13.5, top: 40, width: 312 }
    for (const square of ['a1', 'h8', 'e4', 'c7'] as Square[]) {
      const { x, y } = centreOf(square, side)
      expect(squareUnder({ x: board.left + x * 39, y: board.top + y * 39 }, board, side)).toBe(square)
    }
  })

  it('changes square exactly at the edge, and has none outside the board', () => {
    const board = { left: 0, top: 0, width: 800 }
    expect(squareUnder({ x: 99.9, y: 0 }, board, 'white')).toBe('a8')
    expect(squareUnder({ x: 100, y: 0 }, board, 'white')).toBe('b8')
    expect(squareUnder({ x: -0.1, y: 10 }, board, 'white')).toBeNull()
    expect(squareUnder({ x: 800, y: 10 }, board, 'white')).toBeNull()
    expect(squareUnder({ x: 10, y: 801 }, board, 'black')).toBeNull()
  })

  it('walks with the arrow keys as the screen shows it, and stops at the edge', () => {
    expect(squareBeside('e4', 'ArrowUp', 'white')).toBe('e5')
    expect(squareBeside('e4', 'ArrowUp', 'black')).toBe('e3')
    expect(squareBeside('e4', 'ArrowRight', 'black')).toBe('d4')
    expect(squareBeside('h1', 'ArrowRight', 'white')).toBe('h1')
    expect(squareBeside('h1', 'ArrowDown', 'white')).toBe('h1')
  })
})
