import { describe, expect, it } from 'vitest'
import type { ChallengeBoardMove, IChallengeBoard } from '../../services/IChallengeBoard'
import { parseLessonNext, readLessonNext, writeLessonNext } from '../LessonNext'

const move = (san: string, from: string, to: string): ChallengeBoardMove => ({ san, from, to, byKing: false, capture: false, check: san.endsWith('+'), mate: false, gain: 0 })
const FEN = 'rnbqk2r/pppp1ppp/8/8/8/8/PPPP1PPP/RNBQK2R b KQkq e3 0 6'

// Castling first; the rook only reaches e1 once the king has castled. Every position asked is kept.
function boardOf() {
  const asked: string[] = []
  const board = {
    moves: (fen: string) => (asked.push(fen), fen.startsWith('castled') ? [move('Re1+', 'f1', 'e1')] : [move('O-O', 'e1', 'g1')]),
    play: () => 'castled b kq - 1 6',
  } as unknown as IChallengeBoard
  return { board, asked }
}
const read = (raw: string | undefined, board = boardOf().board) => readLessonNext(raw, { fen: FEN, side: 'WHITE' }, board)

describe('readLessonNext', () => {
  it('reads the sentence and the moves, played one after the other while the other side passes', () => {
    const { board, asked } = boardOf()
    const next = read('Um peão a mais, e o rei preto no meio | O-O: o rei sai do centro | Re1: mira a coluna aberta', board)
    expect(next).toEqual({
      sentence: 'Um peão a mais, e o rei preto no meio',
      steps: [
        { san: 'O-O', from: 'e1', to: 'g1', why: 'o rei sai do centro' },
        { san: 'Re1+', from: 'f1', to: 'e1', why: 'mira a coluna aberta' },
      ],
    })
    expect(asked).toEqual([FEN.replace(' b KQkq e3 ', ' w KQkq - '), 'castled w kq - 1 6'])
  })

  it('comes back the same from what it writes and from what is stored', () => {
    const next = read('Rei seguro | O-O: sai do centro')!
    expect(read(writeLessonNext(next))).toEqual(next)
    expect(parseLessonNext(JSON.parse(JSON.stringify(next)))).toEqual(next)
  })

  it('tells a file that says nothing from one that says there is none', () => {
    expect(read(undefined)).toBeUndefined()
    expect(read('  ')).toBeNull()
  })

  it.each([
    ['Rei seguro', 'precisa de 1 a 3 lances'],
    ['Rei seguro | O-O: a | O-O: a | O-O: a | O-O: a', 'e tem 4'],
    ['Rei seguro | O-O', 'quer "lance: motivo"'],
    ['Rei seguro | O-O:', 'está sem o motivo de O-O'],
    [' | O-O: sai do centro', 'está sem a frase'],
    ['Rei seguro | Re1: antes do roque', 'Re1 não é um lance possível'],
    [`${'a '.repeat(17)}| O-O: sai`, 'a frase tem 17 palavras'],
    [`Rei seguro | O-O: ${'a '.repeat(13)}`, 'o motivo de O-O tem 13 palavras'],
  ])('refuses "%s"', (raw, problem) => {
    expect(() => read(raw)).toThrow(problem)
  })
})

it.each([null, undefined, {}, { sentence: 'a' }, { sentence: 'a', steps: [] }, { sentence: 'a', steps: [{ san: 'O-O' }] }])('takes %j from the database as no plan', (value) => {
  expect(parseLessonNext(value)).toBeNull()
})
