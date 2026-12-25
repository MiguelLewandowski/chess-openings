import { describe, expect, it } from 'vitest'
import { answerMove, capturedPiece, impossibleReason, moveByHand, positionStatus, shutSquares, shutters, squareReason, verdictReason, wayOut, wrongReason } from '../challenge-proof'

const CORRIDOR = '6k1/5ppp/8/8/8/8/5PPP/R2R2K1 w - - 0 1'
const WINDOW = '6k1/5pp1/7p/8/8/8/5PPP/3R2K1 w - - 0 1'
const LOOSE = '6k1/1b3ppp/2n5/8/8/8/5PPP/1R4K1 w - - 0 1'
const hand = (fen: string, from: string, to: string) => moveByHand(fen, from, to)!

describe('why a move is not the answer', () => {
  it('shows the way out of a check that is not mate', () => {
    expect(wrongReason('mate', hand(WINDOW, 'd1', 'd8'))).toEqual({ kind: 'flees', from: 'g8', to: 'h7' })
    // The rook on a7 takes; the bishop on e7 gets in front.
    expect(wayOut('R5k1/r4ppp/8/8/8/8/5PPP/6K1 b - - 0 1')).toEqual({ kind: 'captured', by: { piece: 'r', square: 'a7' }, at: 'a8' })
    expect(wayOut('R5k1/4bppp/8/8/8/8/5PPP/6K1 b - - 0 1')).toEqual({ kind: 'blocked', by: { piece: 'b', square: 'e7' }, at: 'd8' })
    expect(wayOut('R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1')).toBeNull()
  })

  it('says that the king takes the piece nobody guards, before any square to run to', () => {
    // The bishop on d3 looks at h7, not at the queen.
    expect(wayOut('6k1/5pQp/8/8/8/3B4/8/6K1 b - - 0 1')).toEqual({ kind: 'king-takes', piece: 'q', from: 'g8', at: 'g7' })
    // It could also run to d7.
    expect(wayOut('4kQ2/8/8/8/8/8/8/6K1 b - - 0 1')).toEqual({ kind: 'king-takes', piece: 'q', from: 'e8', at: 'f8' })
    // Taking a pawn on the way out is still running away.
    expect(wayOut('R5k1/5pPp/8/8/8/8/5PP1/6K1 b - - 0 1')).toEqual({ kind: 'flees', from: 'g8', to: 'g7' })
  })

  it('tells the move that does not attack the king and the one that draws', () => {
    expect(wrongReason('mate', hand(CORRIDOR, 'd1', 'd7'))).toEqual({ kind: 'no-check' })
    expect(wrongReason('mate', hand('7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', 'g1', 'g6'))).toEqual({ kind: 'stalemate' })
  })

  it('counts what a capture wins and what it loses', () => {
    expect(wrongReason('safe-capture', hand('2b3k1/1p3ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', 'b1', 'b7'))).toEqual({ kind: 'loses', wins: 'p', loses: 'r', by: { piece: 'b', square: 'c8' }, at: 'b7' })
    expect(wrongReason('safe-capture', hand(LOOSE, 'b1', 'b6'))).toEqual({ kind: 'no-capture' })
    expect(capturedPiece(hand(LOOSE, 'b1', 'b7'))).toBe('b')
  })

  it('tells what each other request wanted', () => {
    expect(wrongReason('flee', hand('R3r2k/8/8/8/8/8/3B4/4K3 w - - 0 1', 'a8', 'e8'))).toEqual({ kind: 'king-stays' })
    expect(wrongReason('block', hand('R3r2k/8/8/8/8/8/3B4/4K3 w - - 0 1', 'e1', 'd1'))).toEqual({ kind: 'not-between' })
    expect(wrongReason('to:e4', hand(CORRIDOR, 'a1', 'a2'))).toEqual({ kind: 'elsewhere' })
  })
})

describe('why a square or a verdict is not the answer', () => {
  it('tells the king why it cannot step there', () => {
    const fen = '7k/8/8/8/8/8/r7/7K w - - 0 1'
    expect(squareReason(fen, 'king-flights', 'h2')).toEqual({ kind: 'square-attacked', by: { piece: 'r', square: 'a2' } })
    expect(squareReason(fen, 'king-flights', 'e4')).toEqual({ kind: 'square-far' })
    expect(squareReason(fen, 'attacked-by:a2', 'b1')).toEqual({ kind: 'not-reached', by: { piece: 'r', square: 'a2' } })
    expect(squareReason(fen, null, 'b1')).toEqual({ kind: 'elsewhere' })
  })

  it('tells mate, check and stalemate apart', () => {
    const check = hand(WINDOW, 'd1', 'd8').after
    expect(verdictReason(check, 'mate')).toEqual({ kind: 'flees', from: 'g8', to: 'h7' })
    expect(verdictReason(check, 'stalemate')).toEqual({ kind: 'checked' })
    expect(verdictReason(hand(CORRIDOR, 'a1', 'a8').after, 'check')).toEqual({ kind: 'no-way-out' })
    expect(verdictReason('7k/8/5KQ1/8/8/8/8/8 b - - 0 1', 'mate')).toEqual({ kind: 'unchecked' })
  })
})

describe('why a piece did not go', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  it.each([
    [START, 'a1', 'a5', { kind: 'in-the-way', at: 'a2' }],
    [START, 'b1', 'b3', { kind: 'walks', piece: 'n' }],
    [START, 'c1', 'c4', { kind: 'walks', piece: 'b' }],
    [START, 'd1', 'd2', { kind: 'own-piece' }],
    [START, 'e2', 'd3', { kind: 'pawn-takes' }],
    [START, 'e2', 'e5', { kind: 'walks', piece: 'p' }],
    ['4k3/8/8/8/8/4p3/4P3/4K3 w - - 0 1', 'e2', 'e3', { kind: 'pawn-blocked' }],
    ['4k3/8/8/8/8/4p3/4P3/4K3 w - - 0 1', 'e2', 'e4', { kind: 'in-the-way', at: 'e3' }],
    ['4k3/4p3/8/8/8/8/8/4K3 b - - 0 1', 'e7', 'e4', { kind: 'walks', piece: 'p' }],
    ['4k3/8/8/8/8/8/7r/4K3 w - - 0 1', 'e1', 'e2', { kind: 'attacked' }],
    ['4r2k/8/8/8/8/8/R7/4K3 w - - 0 1', 'a2', 'a5', { kind: 'in-check' }],
    ['4r2k/8/8/8/8/8/4R3/4K3 w - - 0 1', 'e2', 'a2', { kind: 'exposes' }],
  ] as const)('%s %s%s', (fen, from, to, reason) => {
    expect(impossibleReason(fen, from, to)).toEqual(reason)
  })

  it('has nothing to say of a move that can be played', () => {
    expect(impossibleReason(START, 'e2', 'e4')).toBeNull()
  })
})

describe('the proof of a mate', () => {
  it('names what shuts every square around the king', () => {
    const mate = hand(CORRIDOR, 'a1', 'a8').after
    expect(positionStatus(mate)).toBe('mate')
    expect(shutters(shutSquares(mate))).toEqual([
      { by: { piece: 'r', square: 'a8' }, squares: ['h8', 'f8'] },
      { by: 'own', squares: ['h7', 'g7', 'f7'] },
    ])
  })

  it('plays the promotion the answer asks for, and the queen otherwise', () => {
    const fen = '8/5P1k/8/6K1/8/8/8/8 w - - 0 1'
    expect(moveByHand(fen, 'f7', 'f8')?.san).toBe('f8=Q')
    expect(moveByHand(fen, 'f7', 'f8', ['f8=N+'])?.san).toBe('f8=N+')
    // Both mate, and the library lists the rook first.
    expect(moveByHand('6k1/3P1ppp/8/8/8/8/8/6K1 w - - 0 1', 'd7', 'd8', ['d8=R#', 'd8=Q#'])?.san).toBe('d8=Q#')
    expect(moveByHand(fen, 'g5', 'g7')).toBeNull()
    expect(answerMove({ fen: CORRIDOR, accept: ['Rd8#', 'Ra8#'], rule: null })?.from).toBe('d1')
    // The queen would block the check too, and be lost for a rook.
    expect(answerMove({ fen: '4r1k1/8/8/8/8/8/8/R2QKB2 w - - 0 1', accept: ['Qe2', 'Be2'], rule: 'block' })?.san).toBe('Be2')
  })
})
