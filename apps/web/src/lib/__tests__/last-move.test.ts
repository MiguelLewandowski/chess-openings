import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { lastMoveSquares } from '../last-move'

const START = new Chess().fen()

// A line played from `initialFen`, as the lessons bring it.
function line(sans: string[], initialFen = START) {
  const game = new Chess(initialFen)
  return sans.map((san, i) => {
    game.move(san)
    return { id: `m${i}`, parentId: i === 0 ? null : `m${i - 1}`, san, fen: game.fen() }
  })
}

describe('lastMoveSquares', () => {
  const moves = line(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O'])

  it('lights nothing before the first move', () => {
    expect(lastMoveSquares(moves, null, START)).toBeUndefined()
  })

  it('lights where the move on the board came from and went to, on both sides', () => {
    expect(lastMoveSquares(moves, 'm0', START)).toEqual(['e2', 'e4'])
    expect(lastMoveSquares(moves, 'm1', START)).toEqual(['e7', 'e5'])
    expect(lastMoveSquares(moves, 'm3', START)).toEqual(['b8', 'c6'])
  })

  it('lights the king squares of a castle', () => {
    expect(lastMoveSquares(moves, 'm6', START)).toEqual(['e1', 'g1'])
  })

  it('starts from the position of the exercise, not from the initial one', () => {
    const fen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'
    expect(lastMoveSquares(line(['e4'], fen), 'm0', fen)).toEqual(['e2', 'e4'])
  })

  it('lights nothing when the move does not fit the position', () => {
    expect(lastMoveSquares([{ id: 'x', parentId: null, san: 'Qh5', fen: START }], 'x', START)).toBeUndefined()
    expect(lastMoveSquares(moves, 'unknown', START)).toBeUndefined()
  })
})
