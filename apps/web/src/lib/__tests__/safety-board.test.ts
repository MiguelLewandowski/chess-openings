import { describe, it, expect } from 'vitest'
import type { SafetyAttemptOutcome, SafetyPieceVerdict } from '@chess-openings/domain'
import { boardSquares, dangerReason, safeReason, safetyArrows, squareCenter, stepSquare } from '../safety-board'

const verdict = (v: Partial<SafetyPieceVerdict> & { square: string }): SafetyPieceVerdict => ({
  piece: 'n',
  color: 'b',
  inDanger: false,
  gain: 0,
  attackers: 0,
  defenders: 0,
  retakers: 0,
  attacker: null,
  defender: null,
  blocker: null,
  ...v,
})

describe('boardSquares', () => {
  it('should list the squares as the student sees them', () => {
    expect(boardSquares('white').slice(0, 2)).toEqual(['a8', 'b8'])
    expect(boardSquares('white').at(-1)).toBe('h1')
    expect(boardSquares('black').slice(0, 2)).toEqual(['h1', 'g1'])
    expect(boardSquares('black').at(-1)).toBe('a8')
  })
})

describe('squareCenter', () => {
  it('should place a square on an 8x8 grid from the student side', () => {
    expect(squareCenter('a1', 'white')).toEqual({ x: 0.5, y: 7.5 })
    expect(squareCenter('a1', 'black')).toEqual({ x: 7.5, y: 0.5 })
  })
})

describe('stepSquare', () => {
  it('should move with the arrow keys as the board is seen, and stop at the edge', () => {
    expect(stepSquare('e4', 'ArrowUp', 'white')).toBe('e5')
    expect(stepSquare('e4', 'ArrowUp', 'black')).toBe('e3')
    expect(stepSquare('a4', 'ArrowLeft', 'white')).toBe('a4')
    expect(stepSquare('h8', 'ArrowRight', 'black')).toBe('g8')
  })
})

describe('safetyArrows', () => {
  const outcome = {
    answer: ['e7'],
    extra: ['a6'],
    pieces: [
      verdict({ square: 'e7', inDanger: true, gain: 3, attacker: { square: 'c6', piece: 'n' } }),
      verdict({ square: 'a6', piece: 'p', attacker: { square: 'b7', piece: 'q' }, defender: { square: 'a8', piece: 'r' } }),
      verdict({ square: 'h7', piece: 'p' }),
    ],
  } as Pick<SafetyAttemptOutcome, 'answer' | 'extra' | 'pieces'>

  it('should draw who takes each piece in danger and who defends a piece tapped by mistake', () => {
    expect(safetyArrows(outcome, 'win')).toEqual([
      { from: 'c6', to: 'e7', tone: 'act' },
      { from: 'a8', to: 'a6', tone: 'defend' },
    ])
  })

  it('should draw the opponent capture as a danger when the student defends', () => {
    expect(safetyArrows(outcome, 'protect')[0]).toEqual({ from: 'c6', to: 'e7', tone: 'danger' })
  })
})

describe('dangerReason', () => {
  const pawn = { square: 'd4', piece: 'p' as const }
  it('should say a cheaper attacker wins even against defenders', () => {
    // A pawn against a rook defended twice: the defenders do not help.
    expect(dangerReason(verdict({ square: 'e5', piece: 'r', inDanger: true, gain: 4, defenders: 2, retakers: 2, attacker: pawn }))).toEqual({ kind: 'cheaper', attacker: pawn })
  })

  it('should count the defenders that really take back, x-ray included', () => {
    const queen = { square: 'b2', piece: 'q' as const }
    expect(dangerReason(verdict({ square: 'e5', piece: 'n', inDanger: true, gain: 3, defenders: 0, retakers: 0, attacker: queen }))).toEqual({ kind: 'undefended', attacker: queen })
    expect(dangerReason(verdict({ square: 'e5', piece: 'n', inDanger: true, gain: 3, defenders: 0, retakers: 1, attacker: { square: 'f3', piece: 'n' } }))).toEqual({
      kind: 'outnumbered',
      attacker: { square: 'f3', piece: 'n' },
      retakers: 1,
    })
  })
})

describe('safeReason', () => {
  it('should explain a safe piece: nobody attacks, a pinned attacker, the king, a defender', () => {
    expect(safeReason(undefined)).toEqual({ kind: 'not-attacked' })
    expect(safeReason(verdict({ square: 'e5' }))).toEqual({ kind: 'not-attacked' })
    const pinned = { square: 'f3', piece: 'n' as const }
    expect(safeReason(verdict({ square: 'e5', attackers: 1, blocker: pinned }))).toEqual({ kind: 'pinned', blocker: pinned })
    expect(safeReason(verdict({ square: 'd2', attackers: 1, blocker: { square: 'e1', piece: 'k' } }))).toEqual({ kind: 'king' })
    const rook = { square: 'a8', piece: 'r' as const }
    expect(safeReason(verdict({ square: 'a6', attackers: 1, attacker: { square: 'b7', piece: 'q' }, defender: rook }))).toEqual({ kind: 'defended', defender: rook })
  })
})
