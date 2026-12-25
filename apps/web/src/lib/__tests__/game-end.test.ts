import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { endDrawings, endLessons, engineLessons, keptEveryPiece, wayOn, type EndLesson } from '../game-end'
import type { Ply, SparringOutcome } from '../sparring'
import type { KeyMoment, MistakeKind } from '../sparring-review'

const LOSS: SparringOutcome = { result: 'loss', reason: 'checkmate' }
const WIN: SparringOutcome = { result: 'win', reason: 'checkmate' }

function game(...sans: string[]): Ply[] {
  const chess = new Chess()
  return [{ fen: chess.fen(), san: null, uci: null, lastMove: null }, ...sans.map((san): Ply => {
    const move = chess.move(san)
    return { fen: chess.fen(), san: move.san, uci: move.from + move.to, lastMove: [move.from, move.to] }
  })]
}

const moment = (index: number, kind: MistakeKind, drop = 20, piece: KeyMoment['mistake']['piece'] = null): KeyMoment => ({
  index, moveNumber: Math.floor(index / 2) + 1, played: '', best: '', drop, mistake: { kind, piece },
})

// A game from a given position, for the ends that take long to reach.
function from(fen: string, ...sans: string[]): Ply[] {
  const chess = new Chess(fen)
  return [{ fen, san: null, uci: null, lastMove: null }, ...sans.map((san): Ply => {
    const move = chess.move(san)
    return { fen: chess.fen(), san: move.san, uci: move.from + move.to + (move.promotion ?? ''), lastMove: [move.from, move.to] }
  })]
}

const RESIGNED: SparringOutcome = { result: 'loss', reason: 'resigned' }

describe('the lesson the board alone shows', () => {
  it('is the mate that was there, before anything else', () => {
    // 4.d3 lets Qxf7# go and loses the queen: one lesson for the move. The bishop is lost later.
    const plies = game('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'd3', 'Nxh5', 'Bd5', 'a6', 'Be6', 'dxe6')
    expect(endLessons(plies, 'white', RESIGNED)).toMatchObject([
      { index: 6, moveNumber: 4, kind: 'missed-mate', piece: null },
      { index: 10, moveNumber: 6, kind: 'lost-piece', piece: 'b' },
    ])
  })

  it('tells a won game about a missed mate only when it went on for long', () => {
    const start = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'
    const soon = from(start, 'h3', 'h6', 'Rd8+', 'Kh7')
    expect(endLessons(soon, 'white', WIN)).toEqual([])
    const late = from(start, 'h3', 'Kf8', 'g3', 'Kg8', 'h4', 'Kf8', 'g4', 'Kg8', 'h5', 'Kf8', 'g5', 'Kg8', 'Rd8#')
    expect(endLessons(late, 'white', WIN)).toMatchObject([{ index: 0, kind: 'missed-mate' }])
  })

  it('is the stalemate of who was ahead, and not of who was behind', () => {
    const plies = from('7k/8/8/6K1/8/8/8/5Q2 w - - 0 1', 'Qf7')
    const draw = { result: 'draw', reason: 'stalemate' } as const
    expect(endLessons(plies, 'white', draw)[0]).toMatchObject({ index: 0, kind: 'stalemate' })
    expect(endLessons(plies, 'black', draw)).toEqual([])
  })

  it('is the mate received when a move stopped it, and never when none did', () => {
    expect(endLessons(game('f3', 'e5', 'g4', 'Qh4#'), 'white', LOSS)[0]).toEqual({ index: 2, moveNumber: 2, kind: 'allowed-mate', piece: null })
    const forced = from('8/8/8/8/8/6k1/r7/7K w - - 0 1', 'Kg1', 'Ra1#')
    expect(endLessons(forced, 'white', LOSS).map(({ kind }) => kind)).not.toContain('allowed-mate')
  })

  it('is the win not finished, from a move with time left to finish it', () => {
    const plies = from('8/8/8/3k4/8/8/8/KQ6 w - - 20 60', 'Qb2', 'Kc4', 'Qb1', 'Kd5', 'Qb2', 'Kc4', 'Qb1', 'Kd5')
    expect(endLessons(plies, 'white', { result: 'draw', reason: 'repetition' })).toMatchObject([{ index: 6, kind: 'not-finished' }])
  })

  it('is the heavier of the piece lost and the piece not taken', () => {
    // The knight goes where a pawn takes it; the black queen then stands free for a move.
    const lost = game('e4', 'e5', 'Nf3', 'd6', 'Ng5', 'Qxg5')
    expect(endLessons(lost, 'white', RESIGNED)).toMatchObject([{ index: 4, moveNumber: 3, kind: 'lost-piece', piece: 'n' }])
    const refused = game('e4', 'e5', 'Nf3', 'Qg5', 'd3', 'Qd8')
    expect(endLessons(refused, 'white', RESIGNED)).toMatchObject([{ index: 4, kind: 'missed-capture', piece: 'q' }])
  })

  it('says nothing of a fair trade, nor of a quiet game', () => {
    expect(endLessons(game('e4', 'e5', 'Nf3', 'Nc6', 'Nxe5', 'Nxe5', 'd4', 'Nc6'), 'black', RESIGNED)).toEqual([])
    expect(endLessons(game('e4', 'd5', 'exd5', 'Qxd5', 'Qf3', 'Qxf3', 'Nxf3'), 'black', RESIGNED)).toEqual([])
    expect(endLessons(game('e4', 'e5'), 'white', RESIGNED)).toEqual([])
    expect(endLessons(game('e4'), 'black', RESIGNED)).toEqual([])
  })

  it('does not ask a mating move to take a piece instead', () => {
    const plies = from('6k1/5ppp/8/8/8/8/5PPP/n2R2K1 w - - 0 1', 'Rd8#')
    expect(endLessons(plies, 'white', WIN)).toEqual([])
  })
})

describe('the lesson the engine finds', () => {
  it('has a name, weighs in the game and follows the same order', () => {
    expect(engineLessons([moment(4, 'inaccuracy', 60), moment(6, 'missed-fork', 14)])).toEqual([])
    expect(engineLessons([moment(4, 'missed-fork', 60, 'r'), moment(8, 'hung-piece', 20, 'n')])).toEqual([
      { index: 8, moveNumber: 5, kind: 'lost-piece', piece: 'n' },
      { index: 4, moveNumber: 3, kind: 'missed-fork', piece: 'r' },
    ])
  })
})

describe('the praise of a won game', () => {
  it('holds only when no piece was ever left to be won', () => {
    expect(keptEveryPiece(game('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'd6', 'Qxf7#'), 'white')).toBe(true)
    // Left on g5 and never taken: still left.
    expect(keptEveryPiece(game('e4', 'e5', 'Nf3', 'd6', 'Ng5', 'a6'), 'white')).toBe(false)
  })
})

describe('the one button of the end', () => {
  const at: EndLesson = { index: 2, moveNumber: 2, kind: 'lost-piece', piece: 'b' }
  it.each([
    ['a lost game with a lesson', { result: 'loss', lesson: at, onTrail: true, counts: true }, 'redo'],
    ['a draw with a lesson', { result: 'draw', lesson: at, onTrail: false, counts: null }, 'redo'],
    ['a lost game with none', { result: 'loss', lesson: null, onTrail: true, counts: true }, 'again'],
    ['a win on the trail', { result: 'win', lesson: at, onTrail: true, counts: true }, 'next'],
    ['a win on the trail not answered yet', { result: 'win', lesson: null, onTrail: true, counts: null }, 'next'],
    ['a win that did not count', { result: 'win', lesson: at, onTrail: true, counts: false }, 'again'],
    ['a win outside the trail', { result: 'win', lesson: at, onTrail: false, counts: null }, 'again'],
  ] as const)('of %s', (_name, facts, expected) => {
    expect(wayOn(facts)).toBe(expected)
  })

  it('starts again on the ladder, where the whole game is the lesson', () => {
    expect(wayOn({ result: 'loss', lesson: at, onTrail: true, counts: false, onLadder: true })).toBe('again')
    expect(wayOn({ result: 'win', lesson: null, onTrail: true, counts: true, onLadder: true })).toBe('next')
  })
})

describe('the last position on the board', () => {
  it('points every piece that gives check at the king, in red for who was mated', () => {
    const fen = game('f3', 'e5', 'g4', 'Qh4#').at(-1)!.fen
    expect(endDrawings(fen, 'white')).toEqual([{ from: 'h4', to: 'e1', ink: 'red' }])
    expect(endDrawings(fen, 'black')).toEqual([{ from: 'h4', to: 'e1', ink: 'green' }])
  })

  it('rings the king that has no move', () => {
    expect(endDrawings('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'white')).toEqual([{ from: 'h8', ink: 'yellow' }])
  })

  it('draws both pieces of a double check, and nothing before the mate', () => {
    // The knight that landed on d6 opened the file of the queen.
    const drawn = endDrawings('r1bqkb1r/pp1n1ppp/2pN1n2/8/3P4/8/PPP1QPPP/R1B1KBNR b KQkq - 0 1', 'white')
    expect(drawn.map(({ from }) => from).sort()).toEqual(['d6', 'e2'])
    expect(endDrawings(new Chess().fen(), 'white')).toEqual([])
  })
})
