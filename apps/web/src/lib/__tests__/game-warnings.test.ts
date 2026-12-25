import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { gameWarnings } from '@chess-openings/domain'
import { ChessWrapper } from '../chess'
import { givesStalemate, losingSquares, mateInOne, pieceInDanger, warningNow } from '../game-warnings'
import type { Ply } from '../sparring'

const allowed = (games: number) => gameWarnings({ games, lossesInARow: 0 }, 'bento')

describe('mateInOne', () => {
  it.each([
    ['back rank', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'],
    ['queen beside the king', '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1'],
    ['two rooks', 'k7/7R/8/8/8/8/8/K5R1 w - - 0 1'],
    ['the scholar’s mate', 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'],
    ['the fool’s mate, with Black', 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2'],
    ['a smothered king', '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1'],
    ['a pawn that becomes a queen', 'k7/7P/1K6/8/8/8/8/8 w - - 0 1'],
    ['a queen backed by a bishop', '5rk1/5pp1/8/8/8/3B3Q/8/6K1 w - - 0 1'],
    ['a rook backed by the king', '4k3/8/4K3/8/8/8/8/7R w - - 0 1'],
    ['a rook and a queen against two pawns', '3k4/3pp3/8/8/8/8/R7/1Q2K3 w - - 0 1'],
    ['a queen backed by a king, with Black', '8/8/8/8/8/1k6/7q/K7 b - - 0 1'],
    ['one mate among many moves', '7k/R7/8/8/8/8/PPP5/1K3R2 w - - 0 1'],
  ])('sees %s', (_name, fen) => {
    const found = mateInOne(fen)
    if (!found) throw new Error('no mate found')
    const game = new Chess(fen)
    expect(game.move(found.san).from).toBe(found.from)
    expect(game.isCheckmate()).toBe(true)
  })

  it.each([
    ['a check the king walks away from', '4k3/8/8/8/8/8/8/R3K3 w Q - 0 1'],
    ['a check a piece can block', '3r2k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'],
    ['a mating queen that can be taken', '6k1/5pp1/8/8/8/7Q/8/6K1 w - - 0 1'],
    ['a king with no move', '7k/5Q2/8/6K1/8/8/8/8 b - - 0 1'],
    ['a mate only a knight on the last rank would give', '6rk/3P2pp/5p2/8/8/8/8/6K1 w - - 0 1'],
    ['a mate for the other side', '6k1/5ppp/8/8/8/8/r4PPP/6K1 w - - 0 1'],
    ['the first move of all', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
    ['the first win, before anything happens', '4k3/3pp3/8/8/8/8/3PP3/R2QKB1R w KQ - 0 1'],
  ])('is silent about %s', (_name, fen) => {
    expect(mateInOne(fen)).toBeNull()
  })
})

describe('pieceInDanger', () => {
  it.each([
    ['a rook attacked by a bishop', '4k3/8/8/8/6b1/8/8/3RK3 w - - 0 1', 'd1'],
    ['a knight nobody defends', '4k3/8/8/3r4/8/8/3N4/7K w - - 0 1', 'd2'],
    ['a defended knight attacked by a pawn', '4k3/8/8/3p4/4N3/3P4/8/4K3 w - - 0 1', 'e4'],
    ['a defended rook attacked by a knight', '4k3/8/8/8/8/1n6/3R4/4K3 w - - 0 1', 'd2'],
    ['a defended queen attacked by a rook', '3rk3/8/8/8/3Q4/2P5/8/4K3 w - - 0 1', 'd4'],
    ['a bishop attacked twice and defended once', '3rk3/8/5n2/3B4/8/2N5/8/4K3 w - - 0 1', 'd5'],
    ['the queen before the knight, when both hang', '4k3/8/8/1p3p2/N3Q3/8/8/4K3 w - - 0 1', 'e4'],
    ['a rook, with Black', '4k3/8/8/3r4/8/4N3/8/4K3 b - - 0 1', 'd5'],
    ['a knight whose defender is pinned', '3rr1k1/8/8/8/3N4/4B3/5P2/4K3 w - - 0 1', 'd4'],
    ['a piece the enemy king can take', '8/8/8/3k4/3B4/8/8/K7 w - - 0 1', 'd4'],
    ['a queen beside a pawn', '4k3/8/2p5/3Q4/8/8/8/4K3 w - - 0 1', 'd5'],
    ['a rook in a corner', '4k3/8/8/8/3b4/8/8/R3K3 w - - 0 1', 'a1'],
  ])('sees %s', (_name, fen, square) => {
    expect(pieceInDanger(fen)?.square).toBe(square)
  })

  it.each([
    ['a fair trade of knights', '4k3/8/5n2/8/4N3/3P4/8/4K3 w - - 0 1'],
    ['a fair trade of queens', '3qk3/8/8/8/3Q4/2P5/8/4K3 w - - 0 1'],
    ['a rook defended against a queen', '3qk3/8/8/8/3R4/2P5/8/4K3 w - - 0 1'],
    ['a knight defended against a rook', '3rk3/8/8/8/3N4/2P5/8/4K3 w - - 0 1'],
    ['a piece attacked twice and defended twice', '3rk3/8/5n2/3B4/2P1P3/8/8/4K3 w - - 0 1'],
    ['a pawn, which is not a piece to a beginner', '3rk3/8/8/8/8/3P4/8/4K3 w - - 0 1'],
    ['a piece attacked only by a pinned one', '4k3/4n3/8/3N4/8/8/8/K3R3 w - - 0 1'],
    ['a defended piece the enemy king looks at', '8/8/8/3k4/3B4/2P5/8/K7 w - - 0 1'],
    ['a student in check, who has something else to see', '4k3/8/8/8/1b5r/8/8/R3K2N w - - 0 1'],
    ['the starting position', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
  ])('is silent about %s', (_name, fen) => {
    expect(pieceInDanger(fen)).toBeNull()
  })

  it('looks only at the rook and the queen when asked to', () => {
    expect(pieceInDanger('4k3/8/8/3r4/8/8/3N4/7K w - - 0 1', 'heavy')).toBeNull()
    expect(pieceInDanger('4k3/8/8/8/6b1/8/8/3RK3 w - - 0 1', 'heavy')).toEqual({ square: 'd1', piece: 'r' })
  })
})

const lost = (fen: string, from: Square) => losingSquares(fen, from, ChessWrapper.getLegalMovesMap(fen).get(from) ?? [])

describe('losingSquares', () => {
  it('marks where the lifted piece would be taken for nothing or for less', () => {
    expect(lost('4k3/3pp3/8/8/8/8/8/K3Q3 w - - 0 1', 'e1').sort()).toEqual(['e6', 'e7'])
    expect(lost('4k3/8/8/1p1p4/8/8/3N4/4K3 w - - 0 1', 'd2').sort()).toEqual(['c4', 'e4'])
  })

  it('sees the attacker that stood behind the piece', () => {
    expect(lost('3kr3/8/8/8/4Q3/8/8/K7 w - - 0 1', 'e4').sort()).toEqual(['e1', 'e2', 'e3', 'e5', 'e6', 'e7', 'e8'])
  })

  it('leaves out a capture that pays, a pawn and the king', () => {
    expect(lost('4k3/2p5/3n4/8/8/8/8/3RK3 w - - 0 1', 'd1')).toContain('d6')
    expect(lost('4k3/2p5/3q4/8/8/8/8/3RK3 w - - 0 1', 'd1')).not.toContain('d6')
    expect(lost('4k3/8/2p5/8/3P4/8/8/4K3 w - - 0 1', 'd4')).toEqual([])
    expect(lost('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1')).toEqual([])
  })
})

describe('givesStalemate', () => {
  it.each([
    ['the queen a knight’s jump from the cornered king', '7k/8/8/6K1/8/8/8/5Q2 w - - 0 1', 'f1f7'],
    ['the queen in the other corner', 'k7/8/8/2Q5/8/8/8/6K1 w - - 0 1', 'c5c7'],
    ['a king that follows its pawn', '4k3/4P3/8/3K4/8/8/8/8 w - - 0 1', 'd5e6'],
    ['a new queen on the board', '8/2P5/k7/8/K7/8/8/8 w - - 0 1', 'c7c8'],
    ['a rook, with Black', '8/8/8/8/8/2k5/7r/K7 b - - 0 1', 'h2b2'],
    ['the last free pawn taken', 'k7/2p5/1K6/8/8/8/8/2Q5 w - - 0 1', 'c1c7'],
    ['the pawn left blocked', '7k/7p/8/6KP/8/8/8/5Q2 w - - 0 1', 'h5h6'],
    ['the whole army against a king', '7k/8/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1', 'e2e4'],
  ])('agrees with the rules about %s', (_name, fen, uci) => {
    const game = new Chess(fen)
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: 'q' })
    expect(givesStalemate(fen, uci)).toBe(game.isStalemate())
  })

  it.each([
    ['7k/8/8/6K1/8/8/8/5Q2 w - - 0 1', 'f1f7'],
    ['k7/8/8/2Q5/8/8/8/6K1 w - - 0 1', 'c5c7'],
    ['4k3/4P3/8/3K4/8/8/8/8 w - - 0 1', 'd5e6'],
    ['8/8/8/8/8/2k5/7r/K7 b - - 0 1', 'h2b2'],
    ['k7/2p5/1K6/8/8/8/8/2Q5 w - - 0 1', 'c1c7'],
  ])('sees it in %s', (fen, uci) => {
    expect(givesStalemate(fen, uci)).toBe(true)
  })

  it.each([
    ['checkmate', '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'f1f8'],
    ['a check with a way out', '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8'],
    ['a king shut in while a pawn can still move', '7k/7p/8/8/8/8/6K1/5Q2 w - - 0 1', 'f1f7'],
    ['the only other piece taken, with the king free', '4k3/8/8/8/3p4/8/8/3QK3 w - - 0 1', 'd1d4'],
    ['a move that is not legal', '7k/8/8/6K1/8/8/8/5Q2 w - - 0 1', 'f1e7'],
    ['a common first move', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e2e4'],
    ['a queen one square too far', '7k/8/8/6K1/8/8/8/5Q2 w - - 0 1', 'f1f6'],
  ])('is silent about %s', (_name, fen, uci) => {
    expect(givesStalemate(fen, uci)).toBe(false)
  })
})

describe('warningNow', () => {
  // White to move: a mate on the back rank, and the knight on b3 attacked by a pawn.
  const MATE = '6k1/5ppp/8/8/p7/1N6/5PPP/3R2K1 w - - 0 1'
  // White to move: only the knight is in danger.
  const DANGER = '4k3/5ppp/8/8/p7/1N6/5PPP/6K1 w - - 0 1'
  const REPLY = '4k3/5ppp/8/8/p7/1N6/5PPP/6K1 b - - 0 1'
  const game = (...fens: string[]): Ply[] => fens.map((fen) => ({ fen, san: null, uci: null, lastMove: null }))

  it('says one thing: the mate comes before the piece in danger', () => {
    expect(warningNow(game(MATE), 'white', allowed(0))).toEqual({ kind: 'mate', square: 'd1', pointed: true })
    expect(warningNow(game(DANGER), 'white', allowed(0))).toEqual({ kind: 'danger', square: 'b3', piece: 'n', pointed: true })
  })

  it('stops pointing in the third game, and stops after three sentences about pieces', () => {
    expect(warningNow(game(MATE), 'white', allowed(2))).toEqual({ kind: 'mate', square: 'd1', pointed: false })
    const turns = (n: number) => game(...Array.from({ length: n }, () => [DANGER, REPLY]).flat().slice(0, 2 * n - 1))
    expect(warningNow(turns(3), 'white', allowed(2))).toMatchObject({ kind: 'danger', pointed: false })
    expect(warningNow(turns(4), 'white', allowed(2))).toBeNull()
    expect(warningNow(turns(4), 'white', allowed(0))).toMatchObject({ kind: 'danger' })
  })

  it('from the seventh game on, speaks of a mate only to who let one go', () => {
    expect(warningNow(game(MATE), 'white', allowed(6))).toBeNull()
    expect(warningNow(game(MATE, REPLY, MATE), 'white', allowed(6))).toMatchObject({ kind: 'mate' })
    expect(warningNow(game(DANGER), 'white', allowed(6))).toBeNull()
  })

  it('is silent on the opponent’s turn and once the warnings left', () => {
    expect(warningNow(game(DANGER), 'black', allowed(0))).toBeNull()
    expect(warningNow(game(MATE), 'white', allowed(10))).toBeNull()
  })
})
