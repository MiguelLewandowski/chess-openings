import { describe, it, expect } from 'vitest'
import { Chess } from 'chess.js'
import { DEFINING_MOVES, cardBoard, definingMoves } from '../card-board'
import { fenAfterMoves } from '../diagnosis'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// gothamchess on Chess.com (13/12/2026): the headline is a strength, the Trompowsky with White.
const GOTHAM_TROMPOWSKY = { family: 'Trompowsky Attack', color: 'white' as const, typicalLine: ['d4', 'Nf6', 'Bg5', 'Ne4'] }

describe('cardBoard', () => {
  it('uses the position the player usually reaches, with the last own move of the line marked', () => {
    const board = cardBoard(GOTHAM_TROMPOWSKY, { markOwnMove: true })
    expect(board.source).toBe('typical')
    expect(board.line).toEqual(['d4', 'Nf6', 'Bg5', 'Ne4'])
    expect(board.fen).toBe(fenAfterMoves(['d4', 'Nf6', 'Bg5', 'Ne4']))
    // 2.Bg5 is White's last move of the line: the Trompowsky's own move.
    expect(board.ownMove).toEqual({ from: 'c1', to: 'g5', san: 'Bg5', ply: 2 })
  })

  it("marks Black's own move when the player has Black", () => {
    const board = cardBoard({ family: 'French Defense', color: 'black', typicalLine: ['e4', 'e6', 'd4', 'd5', 'e5'] }, { markOwnMove: true })
    expect(board.ownMove).toEqual({ from: 'd7', to: 'd5', san: 'd5', ply: 3 })
  })

  it('draws no arrow when it is not asked for (a weakness without a lesson)', () => {
    expect(cardBoard(GOTHAM_TROMPOWSKY, { markOwnMove: false }).ownMove).toBeNull()
  })

  it('falls back to the moves that define the opening when the games share no line', () => {
    const board = cardBoard({ ...GOTHAM_TROMPOWSKY, typicalLine: [] }, { markOwnMove: true })
    expect(board.source).toBe('defining')
    expect(board.line).toEqual(['d4', 'Nf6', 'Bg5'])
    expect(board.ownMove).toEqual({ from: 'c1', to: 'g5', san: 'Bg5', ply: 2 })
  })

  it('reads the family the way the platforms write it (apostrophes, hyphens, a variation after a comma)', () => {
    expect(definingMoves("Queen's Gambit Declined")).toEqual(['d4', 'd5', 'c4', 'e6'])
    expect(definingMoves('Queens Gambit Declined')).toEqual(['d4', 'd5', 'c4', 'e6'])
    expect(definingMoves('Caro-Kann Defense, Advance Variation')).toEqual(['e4', 'c6'])
  })

  it('shows the starting position, never nothing, for a family it does not know or no opening at all', () => {
    const unknown = cardBoard({ family: 'Unknown', color: 'white', typicalLine: [] }, { markOwnMove: true })
    expect(unknown).toEqual({ fen: START, line: [], source: 'start', ownMove: null })
    expect(cardBoard(null, { markOwnMove: true })).toEqual({ fen: START, line: [], source: 'start', ownMove: null })
  })

  it('keeps only the legal prefix of a line that breaks', () => {
    const board = cardBoard({ family: 'Sicilian Defense', color: 'black', typicalLine: ['e4', 'c5', 'Qh5xyz'] }, { markOwnMove: true })
    expect(board.line).toEqual(['e4', 'c5'])
    expect(board.ownMove).toEqual({ from: 'c7', to: 'c5', san: 'c5', ply: 1 })
  })

  it('every line of the table is legal from the initial position', () => {
    for (const [family, moves] of Object.entries(DEFINING_MOVES)) {
      const chess = new Chess()
      for (const san of moves) expect(() => chess.move(san), `${family}: ${san}`).not.toThrow()
    }
  })
})
