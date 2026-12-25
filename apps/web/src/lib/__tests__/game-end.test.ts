import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { endMoment, endDrawings, wayOn, type EndMoment } from '../game-end'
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

const PLAYED = game('e4', 'e5', 'Nf3', 'Nc6', 'Ba6', 'bxa6', 'd3', 'd6')

describe('the moment the end of a game shows', () => {
  it('is the mate the student let through, before any other mistake of a lost game', () => {
    const plies = game('f3', 'e5', 'g4', 'Qh4#')
    expect(endMoment([moment(0, 'hung-piece', 60, 'q'), moment(2, 'allowed-mate', 10)], plies, LOSS)).toEqual({ index: 2, moveNumber: 2, kind: 'allowed-mate', piece: null, decided: true })
  })

  it('is the piece given away when nothing else ended the game, and says it was free only when it was', () => {
    expect(endMoment([moment(6, 'missed-mate', 90), moment(4, 'hung-piece', 25, 'b')], PLAYED, LOSS)).toEqual({ index: 4, moveNumber: 3, kind: 'free-piece', piece: 'b', decided: true })
  })

  it('does not call free a piece that was left there or that could be taken back', () => {
    const left = game('e4', 'e5', 'Ba6', 'd6')
    expect(endMoment([moment(2, 'hung-piece', 25, 'b')], left, LOSS)).toMatchObject({ kind: 'hung-piece', decided: false })
    // The queen on d5 falls to the knight, and the e4 pawn takes back.
    const traded = game('e4', 'd6', 'Qh5', 'Nf6', 'Qd5', 'Nxd5')
    expect(endMoment([moment(4, 'hung-piece', 40, 'q')], traded, LOSS)).toMatchObject({ kind: 'hung-piece', decided: false })
  })

  it('leaves for last a mate the other side did not see', () => {
    expect(endMoment([moment(0, 'allowed-mate', 80), moment(2, 'missed-fork', 30, 'r')], game('e4', 'e5', 'Nf3', 'Nc6'), LOSS)).toMatchObject({ kind: 'missed-fork' })
  })

  it('is the mate that got away in a game that was not lost', () => {
    const moments = [moment(4, 'hung-piece', 60, 'b'), moment(6, 'missed-mate', 20)]
    expect(endMoment(moments, PLAYED, WIN)).toMatchObject({ index: 6, kind: 'missed-mate', decided: false })
    expect(endMoment(moments, PLAYED, { result: 'draw', reason: 'repetition' })).toMatchObject({ kind: 'missed-mate' })
  })

  it('is the last move when it left the other side with none', () => {
    const plies = game(...'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6 Qe6'.split(' '))
    expect(endMoment([moment(4, 'missed-mate'), moment(18, 'inaccuracy', 50)], plies, { result: 'draw', reason: 'stalemate' })).toMatchObject({ index: 18, moveNumber: 10, kind: 'stalemate', decided: true })
  })

  it('is, among equals, the one that cost the most', () => {
    expect(endMoment([moment(0, 'missed-capture', 12, 'n'), moment(6, 'missed-capture', 30, 'r')], PLAYED, LOSS)).toMatchObject({ index: 6, piece: 'r' })
  })

  it('is a heavy mistake before a light one, whatever its kind', () => {
    const light = moment(4, 'hung-piece', 7, 'b')
    expect(endMoment([light, moment(6, 'missed-mate', 40)], PLAYED, LOSS)).toMatchObject({ index: 6, kind: 'missed-mate', decided: true })
    expect(endMoment([light], PLAYED, LOSS)).toMatchObject({ index: 4, kind: 'free-piece', decided: false })
  })

  it('names the piece left where it was already attacked, once the game took it', () => {
    // The pawn on c6 attacked the bishop; the knight could take back.
    const guarded = game(...'e4 e5 Nc3 Nf6 Nf3 d6 Bb5+ c6 O-O cxb5'.split(' '))
    expect(endMoment([moment(8, 'inaccuracy', 40)], guarded, LOSS)).toMatchObject({ index: 8, kind: 'hung-piece', piece: 'b', decided: false })
    const alone = game(...'e4 e5 Nf3 d6 Bb5+ c6 O-O cxb5'.split(' '))
    expect(endMoment([moment(6, 'inaccuracy', 40)], alone, LOSS)).toMatchObject({ kind: 'free-piece', piece: 'b', decided: true })
    // A fair trade is no piece lost.
    const traded = game(...'e4 e5 Nf3 Nc6 Nd4 Nxd4 c3'.split(' '))
    expect(endMoment([moment(6, 'inaccuracy', 40)], traded, LOSS)).toBeNull()
  })

  it('is none when no mistake has a name', () => {
    expect(endMoment([], PLAYED, LOSS)).toBeNull()
    expect(endMoment([moment(0, 'inaccuracy', 90)], PLAYED, LOSS)).toBeNull()
  })
})

describe('the one button of the end', () => {
  const at: EndMoment = { index: 2, moveNumber: 2, kind: 'hung-piece', piece: 'b', decided: true }
  it.each([
    ['a lost game with a move to redo', { result: 'loss', moment: at, onTrail: true, counts: true }, 'redo'],
    ['a draw with a move to redo', { result: 'draw', moment: at, onTrail: false, counts: null }, 'redo'],
    ['a lost game with none', { result: 'loss', moment: null, onTrail: true, counts: true }, 'again'],
    ['a win on the trail', { result: 'win', moment: at, onTrail: true, counts: true }, 'next'],
    ['a win on the trail not answered yet', { result: 'win', moment: null, onTrail: true, counts: null }, 'next'],
    ['a win that did not count', { result: 'win', moment: at, onTrail: true, counts: false }, 'again'],
    ['a win outside the trail', { result: 'win', moment: at, onTrail: false, counts: null }, 'again'],
  ] as const)('of %s', (_name, facts, expected) => {
    expect(wayOn(facts)).toBe(expected)
  })

  it('starts again on the ladder, where the whole game is the lesson', () => {
    expect(wayOn({ result: 'loss', moment: at, onTrail: true, counts: false, onLadder: true })).toBe('again')
    expect(wayOn({ result: 'win', moment: null, onTrail: true, counts: true, onLadder: true })).toBe('next')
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
