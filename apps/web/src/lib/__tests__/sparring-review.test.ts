import { describe, it, expect } from 'vitest'
import { Chess } from 'chess.js'
import { classifyMistake, costlyMoves, keyMoments, type PositionAnalysis, type ReviewPly } from '../sparring-review'

describe('classifyMistake', () => {
  it('should spot a missed mate in one (Scholar\'s mate left on the board)', () => {
    const fen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
    expect(classifyMistake(fen, 'd2d3', 'h5f7', 'white')).toEqual({ kind: 'missed-mate', piece: null })
  })

  it('should spot a move that lets the opponent mate in one', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3'
    expect(classifyMistake(fen, 'g8f6', 'g7g6', 'black')).toEqual({ kind: 'allowed-mate', piece: null })
  })

  it('should spot a piece left where it is taken for free', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    expect(classifyMistake(fen, 'f1a6', 'g1f3', 'white')).toEqual({ kind: 'hung-piece', piece: 'b' })
  })

  it('should not call a fair trade a hung piece (Bxf6 answered by a pawn taking back)', () => {
    // 1.d4 Nf6 2.Bg5 d5: White takes the knight, Black takes the bishop back. Even material.
    const fen = 'rnbqkb1r/ppp1pppp/5n2/3p2B1/3P4/8/PPP1PPPP/RN1QKBNR w KQkq d6 0 3'
    expect(classifyMistake(fen, 'g5f6', 'e2e3', 'white').kind).not.toBe('hung-piece')
  })

  it('should not blame the move for a piece that was already hanging before it', () => {
    // The knight on e5 is attacked by the d6 pawn and undefended before White moves the king.
    const fen = '4k3/8/3p4/4N3/8/8/8/4K3 w - - 0 1'
    expect(classifyMistake(fen, 'e1d1', 'e5c6', 'white').kind).not.toBe('hung-piece')
  })

  it('should still call it hung when the move leaves a second piece hanging next to an old one', () => {
    // The knight on e5 already hangs; Ba6 hangs the bishop too, and the pawn can take either.
    const fen = 'rn2k3/1p6/3p4/4N3/8/8/8/4KB2 w - - 0 1'
    expect(classifyMistake(fen, 'f1a6', 'e5c6', 'white')).toMatchObject({ kind: 'hung-piece' })
  })

  it('should spot a missed knight fork of king and rook', () => {
    const fen = 'r3k3/8/8/3N4/8/8/8/6K1 w - - 0 1'
    expect(classifyMistake(fen, 'g1h1', 'd5c7', 'white')).toEqual({ kind: 'missed-fork', piece: 'r' })
  })

  it('should spot a free piece left uncaptured', () => {
    const fen = '4k3/8/8/3q4/8/4N3/8/4K3 w - - 0 1'
    expect(classifyMistake(fen, 'e1f2', 'e3d5', 'white')).toEqual({ kind: 'missed-capture', piece: 'q' })
  })

  it('should call it a plain inaccuracy when no rule holds', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    expect(classifyMistake(fen, 'a2a3', 'e2e4', 'white')).toEqual({ kind: 'inaccuracy', piece: null })
  })
})

describe('keyMoments', () => {
  // 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.d3: White's 4th move misses Qxf7#.
  const sans = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'd3']
  const game = new Chess()
  const plies: ReviewPly[] = sans.map((san) => {
    const fen = game.fen()
    const move = game.move(san)
    return { fen, uci: move.from + move.to, san: move.san }
  })
  const cp = (value: number): PositionAnalysis['evaluation'] => ({ kind: 'cp', cp: value })
  // Evaluations of the position before each ply, from White's side.
  const analyses: PositionAnalysis[] = [
    { evaluation: cp(30), bestMove: 'e2e4' },
    { evaluation: cp(30), bestMove: 'e7e5' },
    // 2.Bc4 is slightly worse than 2.Nf3: a small drop, under the threshold.
    { evaluation: cp(40), bestMove: 'g1f3' },
    { evaluation: cp(25), bestMove: 'g8f6' },
    // 3.Qh5 drops a lot (pretend), and is not the engine's move.
    { evaluation: cp(30), bestMove: 'b1c3' },
    { evaluation: cp(-200), bestMove: 'g7g6' },
    { evaluation: { kind: 'mate', winner: 'white', moves: 1 }, bestMove: 'h5f7' },
  ]
  const final: PositionAnalysis = { evaluation: cp(-100), bestMove: 'f6e4' }

  it('should keep only the student\'s moves that lost enough, in game order, with the better move', () => {
    const moments = costlyMoves(plies, analyses, final, 'white')

    expect(moments.map((m) => m.played)).toEqual(['Qh5', 'd3'])
    expect(moments[1]).toMatchObject({ index: 6, moveNumber: 4, best: 'Qxf7#', mistake: { kind: 'missed-mate' } })
    expect(moments[1].drop).toBeGreaterThan(moments[0].drop)
  })

  it('should judge the other side\'s moves when the student played Black', () => {
    const moments = keyMoments(costlyMoves(plies, analyses, final, 'black'))
    // 3...Nf6 let White's eval climb from -200 to a mate: Black's big drop.
    expect(moments.map((m) => m.played)).toEqual(['Nf6'])
    expect(moments[0].mistake.kind).toBe('allowed-mate')
  })

  it('should show at most three moments, the biggest drops', () => {
    const many: ReviewPly[] = []
    const manyAnalyses: PositionAnalysis[] = []
    const g = new Chess()
    const line = ['a3', 'a6', 'b3', 'b6', 'c3', 'c6', 'd3', 'd6', 'e3']
    const evals = [100, 0, 300, 0, 600, 0, 900, 0, 1000]
    line.forEach((san, i) => {
      const fen = g.fen()
      const move = g.move(san)
      many.push({ fen, uci: move.from + move.to, san: move.san })
      // White always "had" e2e4; each white move then loses to the next eval of -X.
      manyAnalyses.push(i % 2 === 0 ? { evaluation: cp(evals[i]), bestMove: 'e2e4' } : { evaluation: cp(-evals[i - 1]), bestMove: 'h7h6' })
    })
    const costly = costlyMoves(many, manyAnalyses, { evaluation: cp(-1000), bestMove: null }, 'white')
    // None of these has a name a beginner could use: not one is marked.
    expect(costly.length).toBeGreaterThan(3)
    expect(keyMoments(costly)).toEqual([])
    const moments = keyMoments(costly.map((moment) => ({ ...moment, mistake: { kind: 'hung-piece', piece: 'n' } as const })))
    expect(moments).toHaveLength(3)
    expect(moments.map((m) => m.played)).toEqual(['c3', 'd3', 'e3'])
  })
})
