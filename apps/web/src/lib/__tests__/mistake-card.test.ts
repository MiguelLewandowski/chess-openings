import { describe, it, expect } from 'vitest'
import { mistakeTree } from '../mistake-card'

describe('mistakeTree', () => {
  it('should ask for the one better move', () => {
    // 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6: Qxf7# is the move.
    const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
    const tree = mistakeTree({ fen, bestMove: 'h5f7' })
    expect(tree.map((m) => m.san)).toEqual(['Qxf7#'])
    expect(tree[0]).toMatchObject({ id: 'm0', parentId: null, isOpponentResponse: false })
  })

  it('should take every mating move when the better move mates', () => {
    // White mates with either rook on the eighth rank.
    const fen = '6k1/5ppp/8/8/8/8/5PPP/R3R1K1 w - - 0 1'
    const tree = mistakeTree({ fen, bestMove: 'a1a8' })
    expect(tree.map((m) => m.san).sort()).toEqual(['Ra8#', 'Re8#'])
    expect(new Set(tree.map((m) => m.id)).size).toBe(2)
  })

  it('should give nothing for a move that is not legal there', () => {
    expect(mistakeTree({ fen: '6k1/5ppp/8/8/8/8/5PPP/R3R1K1 w - - 0 1', bestMove: 'h1h8' })).toEqual([])
  })
})
