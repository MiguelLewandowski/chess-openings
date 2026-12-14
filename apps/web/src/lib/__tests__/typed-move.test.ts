import { describe, expect, it } from 'vitest'
import { describePosition, hintedPiece, opponentMoveToAnnounce, parseTypedMove } from '@/lib/typed-move'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
// 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5: White can castle short.
const ITALIAN = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'
// White knights on b1 and f3, d2 empty: "Nd2" is ambiguous.
const TWO_KNIGHTS = 'rnbqkbnr/pppppppp/8/8/8/5N2/PPP1PPPP/RNBQKB1R w KQkq - 0 1'
// White pawn on b7 ready to promote on a8 (capture) or b8.
const PROMOTION = 'r3k3/1P6/8/8/8/8/8/4K3 w - - 0 1'
// Black to move after 1.e4.
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'
// White king e1 and rook a1 can both reach d1/d2-ish squares: king on e1, rook on d8? Use a
// position where "R" means king in Portuguese and rook in English.
const KING_AND_ROOK = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1'

const ok = (from: string, to: string, promotion?: string) => ({ ok: true, move: promotion ? { from, to, promotion } : { from, to } })

describe('parseTypedMove', () => {
  it('reads a pawn move in SAN', () => {
    expect(parseTypedMove('e4', START, ['pt'])).toEqual(ok('e2', 'e4'))
  })

  it('reads piece moves in Portuguese, English and Spanish letters', () => {
    expect(parseTypedMove('Cf3', START, ['pt'])).toEqual(ok('g1', 'f3'))
    expect(parseTypedMove('Nf3', START, ['pt'])).toEqual(ok('g1', 'f3'))
    expect(parseTypedMove('Nf3', START, ['en'])).toEqual(ok('g1', 'f3'))
    expect(parseTypedMove('Cf3', START, ['es'])).toEqual(ok('g1', 'f3'))
    expect(parseTypedMove('Bc4', ITALIAN, ['pt'])).toEqual({ ok: false, reason: 'illegal' })
    expect(parseTypedMove('Ab5', ITALIAN, ['es'])).toEqual(ok('c4', 'b5'))
  })

  it('reads coordinates, with or without a dash', () => {
    expect(parseTypedMove('e2e4', START, ['pt'])).toEqual(ok('e2', 'e4'))
    expect(parseTypedMove('g1-f3', START, ['pt'])).toEqual(ok('g1', 'f3'))
  })

  it('reads castling written with letters or zeros', () => {
    expect(parseTypedMove('O-O', ITALIAN, ['pt'])).toEqual(ok('e1', 'g1'))
    expect(parseTypedMove('0-0', ITALIAN, ['pt'])).toEqual(ok('e1', 'g1'))
    expect(parseTypedMove('o-o', ITALIAN, ['en'])).toEqual(ok('e1', 'g1'))
    expect(parseTypedMove('e1g1', ITALIAN, ['pt'])).toEqual(ok('e1', 'g1'))
  })

  it('ignores check marks, capture signs, annotations and spaces', () => {
    expect(parseTypedMove(' Nxe5 ', ITALIAN, ['en'])).toEqual(ok('f3', 'e5'))
    expect(parseTypedMove('Ne5', ITALIAN, ['en'])).toEqual(ok('f3', 'e5'))
    expect(parseTypedMove('Bxf7+', ITALIAN, ['pt'])).toEqual(ok('c4', 'f7'))
    expect(parseTypedMove('Bf7+!?', ITALIAN, ['pt'])).toEqual(ok('c4', 'f7'))
  })

  it('accepts lower-case piece letters when only one move fits', () => {
    expect(parseTypedMove('nf3', START, ['en'])).toEqual(ok('g1', 'f3'))
    expect(parseTypedMove('cf3', START, ['pt'])).toEqual(ok('g1', 'f3'))
  })

  it('reads a move for Black', () => {
    expect(parseTypedMove('e5', AFTER_E4, ['pt'])).toEqual(ok('e7', 'e5'))
    expect(parseTypedMove('Cc6', AFTER_E4, ['pt'])).toEqual(ok('b8', 'c6'))
  })

  it('reads promotion in SAN and coordinates, with the piece in any language', () => {
    expect(parseTypedMove('b8=Q', PROMOTION, ['en'])).toEqual(ok('b7', 'b8', 'q'))
    expect(parseTypedMove('b8=D', PROMOTION, ['pt'])).toEqual(ok('b7', 'b8', 'q'))
    expect(parseTypedMove('b8C', PROMOTION, ['pt'])).toEqual(ok('b7', 'b8', 'n'))
    expect(parseTypedMove('bxa8=D+', PROMOTION, ['pt'])).toEqual(ok('b7', 'a8', 'q'))
    expect(parseTypedMove('b7b8n', PROMOTION, ['en'])).toEqual(ok('b7', 'b8', 'n'))
  })

  it('promotes to a queen when the piece is left out, as the board does', () => {
    expect(parseTypedMove('b8', PROMOTION, ['pt'])).toEqual(ok('b7', 'b8', 'q'))
    expect(parseTypedMove('b7b8', PROMOTION, ['pt'])).toEqual(ok('b7', 'b8', 'q'))
  })

  it('reads "R" by the course language: king in Portuguese, rook in English', () => {
    expect(parseTypedMove('Rd1', KING_AND_ROOK, ['pt'])).toEqual(ok('e1', 'd1'))
    expect(parseTypedMove('Rd1', KING_AND_ROOK, ['en'])).toEqual(ok('a1', 'd1'))
    // Only the rook reaches a5: the other reading is used.
    expect(parseTypedMove('Ra5', KING_AND_ROOK, ['pt'])).toEqual(ok('a1', 'a5'))
  })

  it('says when two pieces could make the move', () => {
    expect(parseTypedMove('Nd2', TWO_KNIGHTS, ['en'])).toEqual({ ok: false, reason: 'ambiguous' })
    expect(parseTypedMove('Cd2', TWO_KNIGHTS, ['pt'])).toEqual({ ok: false, reason: 'ambiguous' })
    expect(parseTypedMove('Nbd2', TWO_KNIGHTS, ['en'])).toEqual(ok('b1', 'd2'))
    expect(parseTypedMove('Cfd2', TWO_KNIGHTS, ['pt'])).toEqual(ok('f3', 'd2'))
  })

  it('tells an illegal move apart from text that is not a move', () => {
    expect(parseTypedMove('e5', START, ['pt'])).toEqual({ ok: false, reason: 'illegal' })
    expect(parseTypedMove('Cf6', START, ['pt'])).toEqual({ ok: false, reason: 'illegal' })
    expect(parseTypedMove('e2e5', START, ['pt'])).toEqual({ ok: false, reason: 'illegal' })
    expect(parseTypedMove('O-O', START, ['pt'])).toEqual({ ok: false, reason: 'illegal' })
    expect(parseTypedMove('banana', START, ['pt'])).toEqual({ ok: false, reason: 'unknown' })
    expect(parseTypedMove('z9', START, ['pt'])).toEqual({ ok: false, reason: 'unknown' })
    expect(parseTypedMove('   ', START, ['pt'])).toEqual({ ok: false, reason: 'empty' })
  })

  it('does not throw on a broken FEN', () => {
    expect(parseTypedMove('e4', 'not a fen', ['pt'])).toEqual({ ok: false, reason: 'illegal' })
  })
})

describe('describePosition', () => {
  it('lists each side by piece, king first and pawns last, squares in file order', () => {
    const sides = describePosition(START)
    expect(sides.toMove).toBe('white')
    expect(sides.white).toEqual([
      { piece: 'king', squares: ['e1'] },
      { piece: 'queen', squares: ['d1'] },
      { piece: 'rook', squares: ['a1', 'h1'] },
      { piece: 'bishop', squares: ['c1', 'f1'] },
      { piece: 'knight', squares: ['b1', 'g1'] },
      { piece: 'pawn', squares: ['a2', 'b2', 'c2', 'd2', 'e2', 'f2', 'g2', 'h2'] },
    ])
    expect(sides.black[0]).toEqual({ piece: 'king', squares: ['e8'] })
  })

  it('leaves out pieces a side no longer has and reads the side to move', () => {
    const sides = describePosition(PROMOTION)
    expect(sides.white).toEqual([
      { piece: 'king', squares: ['e1'] },
      { piece: 'pawn', squares: ['b7'] },
    ])
    expect(sides.black).toEqual([
      { piece: 'king', squares: ['e8'] },
      { piece: 'rook', squares: ['a8'] },
    ])
    expect(describePosition(AFTER_E4).toMove).toBe('black')
  })
})

describe('hintedPiece', () => {
  it('names the piece and the square the piece hint marks', () => {
    expect(hintedPiece(START, 'Nf3')).toEqual({ piece: 'knight', square: 'g1' })
    expect(hintedPiece(ITALIAN, 'O-O')).toEqual({ piece: 'king', square: 'e1' })
  })

  it('is null when the move cannot be played', () => {
    expect(hintedPiece(START, 'Nf6')).toBeNull()
  })
})

describe('opponentMoveToAnnounce', () => {
  const reply = { san: 'e5', fen: AFTER_E4, isOpponentResponse: true }
  const mine = { ...reply, isOpponentResponse: false }

  it('names the reply when the coach speaks about something else', () => {
    expect(opponentMoveToAnnounce(reply, 'idle', { kind: 'text', text: 'A ideia é...' })).toBe(reply)
  })

  it('stays quiet when the coach already names it, while it thinks, or after the student moves', () => {
    expect(opponentMoveToAnnounce(reply, 'idle', { kind: 'move', key: 'opponentPlayed', san: 'e5', fenAfter: AFTER_E4 })).toBeNull()
    expect(opponentMoveToAnnounce(reply, 'thinking', { kind: 'text', text: 'x' })).toBeNull()
    expect(opponentMoveToAnnounce(mine, 'idle', { kind: 'text', text: 'x' })).toBeNull()
    expect(opponentMoveToAnnounce(undefined, 'idle', { kind: 'text', text: 'x' })).toBeNull()
    expect(opponentMoveToAnnounce(reply, 'error', { kind: 'move', key: 'notTheory', san: 'h6', fenAfter: AFTER_E4 })).toBeNull()
    expect(opponentMoveToAnnounce(reply, 'idle', { kind: 'copy', key: 'hintPiece' })).toBeNull()
  })
})
