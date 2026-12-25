import { describe, expect, it } from 'vitest'
import { isLobby, material, moveGrid, pickColor, stepView } from '../game-panel'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('moveGrid', () => {
  it('pairs the moves by number and keeps the ply of each one', () => {
    expect(moveGrid(['e4', 'e5', 'Cf3'], START)).toEqual([
      { number: 1, white: { ply: 1, san: 'e4' }, black: { ply: 2, san: 'e5' } },
      { number: 2, white: { ply: 3, san: 'Cf3' }, black: null },
    ])
  })

  it('starts at the position own move number, with an empty white cell when Black moves first', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 7'
    expect(moveGrid(['e5', 'Cf3', 'Cc6'], fen)).toEqual([
      { number: 7, white: null, black: { ply: 1, san: 'e5' } },
      { number: 8, white: { ply: 2, san: 'Cf3' }, black: { ply: 3, san: 'Cc6' } },
    ])
  })

  it('is empty before the first move', () => {
    expect(moveGrid([], START)).toEqual([])
  })
})

describe('material', () => {
  it('has nothing captured and no advantage at the start', () => {
    expect(material(START)).toEqual({ white: { captured: [], advantage: 0 }, black: { captured: [], advantage: 0 } })
  })

  it('lists what each side took, cheapest first, and the advantage of the side ahead', () => {
    // White took a knight and a pawn; Black took a pawn.
    const fen = 'r1bqkbnr/pp1ppppp/8/8/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 5'
    expect(material(fen)).toEqual({
      white: { captured: ['p', 'n'], advantage: 3 },
      black: { captured: ['p'], advantage: 0 },
    })
  })

  it('counts a promoted queen as material, not as a negative capture', () => {
    // White promoted (two queens, seven pawns): the extra queen is not a capture by Black.
    const fen = '4k3/8/8/8/8/8/PPPPPPP1/QQ2K3 w - - 0 40'
    const result = material(fen)
    expect(result.white.advantage).toBe(7 + 18)
    expect(result.black.captured).toEqual(['p', 'n', 'n', 'b', 'b', 'r', 'r'])
    expect(result.white.captured).toEqual(['p', 'p', 'p', 'p', 'p', 'p', 'p', 'p', 'n', 'n', 'b', 'b', 'r', 'r', 'q'])
  })

  it('shows only what was taken since the start of a game with fewer pieces', () => {
    const start = '4k3/3pp3/8/8/8/8/3PP3/R2QKB1R w KQ - 0 1'
    expect(material(start, start)).toEqual({ white: { captured: [], advantage: 0 }, black: { captured: [], advantage: 0 } })
    expect(material('4k3/3p4/8/8/8/8/3PP3/3QKB1R b K - 0 9', start)).toEqual({ white: { captured: ['p'], advantage: 0 }, black: { captured: ['r'], advantage: 0 } })
  })
})

describe('stepView', () => {
  it('moves one ply back and forward with the side arrows, within the game', () => {
    expect(stepView('ArrowLeft', 5, 10)).toBe(4)
    expect(stepView('ArrowRight', 5, 10)).toBe(6)
    expect(stepView('ArrowLeft', 0, 10)).toBe(0)
    expect(stepView('ArrowRight', 10, 10)).toBe(10)
  })

  it('jumps to the start and to the last move, like Lichess (up/down) and Home/End', () => {
    expect(stepView('ArrowUp', 5, 10)).toBe(0)
    expect(stepView('Home', 5, 10)).toBe(0)
    expect(stepView('ArrowDown', 5, 10)).toBe(10)
    expect(stepView('End', 5, 10)).toBe(10)
  })

  it('ignores any other key', () => {
    expect(stepView('a', 5, 10)).toBeNull()
    expect(stepView('Enter', 5, 10)).toBeNull()
  })
})

describe('pickColor', () => {
  it('keeps a chosen side', () => {
    expect(pickColor('white', () => 0.9)).toBe('white')
    expect(pickColor('black', () => 0.1)).toBe('black')
  })

  it('draws a side for "random"', () => {
    expect(pickColor('random', () => 0.2)).toBe('white')
    expect(pickColor('random', () => 0.7)).toBe('black')
  })
})

describe('isLobby', () => {
  it('opens the opponent picker when the page is opened from the menu', () => {
    expect(isLobby({})).toBe(true)
    expect(isLobby({ from: '/lessons/abc' })).toBe(true)
  })

  it('goes straight to the board from a lesson position or from the picker', () => {
    expect(isLobby({ fen: START })).toBe(false)
    expect(isLobby({ n: 'k3j2' })).toBe(false)
  })
})
