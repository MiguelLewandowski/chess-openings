import { describe, expect, it } from 'vitest'
import type { ChallengeBoardMove, IChallengeBoard } from '../../services/IChallengeBoard'
import { parseLessonNext, readLessonNext, writeLessonNext, type LessonNextTags } from '../LessonNext'

const move = (san: string, from: string, to: string): ChallengeBoardMove => ({ san, from, to, byKing: false, capture: false, check: san.endsWith('+'), mate: false, gain: 0 })
const FEN = 'rnbqk2r/pppp1ppp/8/8/8/8/PPPP1PPP/RNBQK2R b KQkq e3 0 6'

// Castling first; the rook only reaches e1 once the king has castled. Every position asked is kept.
function boardOf(status = 'normal') {
  const asked: string[] = []
  const board = {
    moves: (fen: string) => (asked.push(fen), fen === FEN ? [move('d6', 'd7', 'd6')] : fen.startsWith('castled') ? [move('Re1+', 'f1', 'e1')] : [move('O-O', 'e1', 'g1')]),
    status: () => status,
    play: () => 'castled b kq - 1 6',
  } as unknown as IChallengeBoard
  return { board, asked }
}
const OTHERWISE = 'Se ...d6 vier antes: c3.'
const read = (next: string | undefined, board = boardOf().board) => readLessonNext({ next, ...(next?.trim() && { otherwise: OTHERWISE }) }, { fen: FEN, side: 'WHITE' }, board)

describe('readLessonNext', () => {
  it('reads the sentence and the moves, played one after the other while the other side passes', () => {
    const { board, asked } = boardOf()
    const next = read('Um peão a mais, e o rei preto no meio | O-O: o rei sai do centro | Re1: mira a coluna aberta', board)
    expect(next).toEqual({
      sentence: 'Um peão a mais, e o rei preto no meio',
      steps: [
        { san: 'O-O', from: 'e1', to: 'g1', why: 'o rei sai do centro' },
        { san: 'Re1', from: 'f1', to: 'e1', why: 'mira a coluna aberta' },
      ],
      reply: null,
      otherwise: OTHERWISE,
    })
    expect(asked).toEqual([FEN.replace(' b KQkq e3 ', ' w KQkq - '), 'castled w kq - 1 6'])
  })

  // The board calls it one whenever the line ended in check, so the check is the author's to say.
  it('says a move is a check only when the author wrote it', () => {
    expect(read('Rei seguro | O-O: sai do centro | Re1+: dá xeque')?.steps[1].san).toBe('Re1+')
  })

  it('comes back the same from what it writes and from what is stored', () => {
    const tags = { next: 'Rei seguro | O-O: sai do centro', reply: 'd6', otherwise: OTHERWISE }
    const next = readLessonNext(tags, { fen: FEN, side: 'WHITE' }, boardOf().board)!
    expect(next).toMatchObject({ reply: 'd6', otherwise: OTHERWISE })
    expect(writeLessonNext(next)).toEqual(tags)
    expect(parseLessonNext(JSON.parse(JSON.stringify(next)))).toEqual(next)
  })

  it('has no move after a mate, and only after a mate', () => {
    const atMate = (tags: LessonNextTags) => readLessonNext(tags, { fen: FEN, side: 'WHITE' }, boardOf('mate').board)
    const next = atMate({ next: 'O cavalo deu mate', otherwise: 'Se o rei escapar, siga com d3.' })!
    expect(next).toEqual({ sentence: 'O cavalo deu mate', steps: [], reply: null, otherwise: 'Se o rei escapar, siga com d3.' })
    expect(parseLessonNext(JSON.parse(JSON.stringify(next)))).toEqual(next)
    expect(atMate(writeLessonNext(next))).toEqual(next)
    expect(atMate({ next: 'O cavalo deu mate' })).toMatchObject({ steps: [], otherwise: null })
    for (const tags of [{ next: 'Mate | O-O: sai do centro' }, { next: 'Mate', reply: 'd6' }]) expect(() => atMate(tags)).toThrow('a linha acaba em mate')
  })

  it('takes a reply only when the other side is to play', () => {
    for (const fen of [FEN, FEN.replace(' b ', ' w ')]) {
      expect(() => readLessonNext({ next: 'Rei seguro | O-O: sai', reply: 'O-O', otherwise: OTHERWISE }, { fen, side: 'WHITE' }, boardOf().board)).toThrow('[NextReply] O-O não é uma resposta possível')
    }
  })

  it('needs the three tags together', () => {
    const at = { fen: FEN, side: 'WHITE' } as const
    expect(() => readLessonNext({ next: 'Rei seguro | O-O: sai' }, at, boardOf().board)).toThrow('[Next] precisa de [NextElse]')
    expect(() => readLessonNext({ reply: 'd6' }, at, boardOf().board)).toThrow('[NextReply] só vale junto de [Next]')
    expect(() => readLessonNext({ next: '', otherwise: OTHERWISE }, at, boardOf().board)).toThrow('[NextElse] só vale junto de [Next]')
  })

  it('tells a file that says nothing from one that says there is none', () => {
    expect(read(undefined)).toBeUndefined()
    expect(read('  ')).toBeNull()
  })

  it.each([
    ['Rei seguro', 'precisa de 1 a 3 lances'],
    ['Rei seguro | O-O: a | O-O: a | O-O: a | O-O: a', 'e tem 4'],
    ['Rei seguro | O-O', 'quer "lance: motivo"'],
    ['Rei seguro | O-O:', 'o motivo de O-O está em branco'],
    [' | O-O: sai do centro', 'a frase está em branco'],
    ['Rei seguro | Re1: antes do roque', 'Re1 não é um lance possível'],
    [`${'a '.repeat(17)}| O-O: sai`, 'a frase tem 17 palavras'],
    [`Rei seguro | O-O: ${'a '.repeat(13)}`, 'o motivo de O-O tem 13 palavras'],
  ])('refuses "%s"', (raw, problem) => {
    expect(() => read(raw)).toThrow(problem)
  })
})

it.each([null, undefined, {}, { sentence: 'a' }, { sentence: 'a', steps: [{ san: 'O-O' }] }])('takes %j from the database as no plan', (value) => {
  expect(parseLessonNext(value)).toBeNull()
})
