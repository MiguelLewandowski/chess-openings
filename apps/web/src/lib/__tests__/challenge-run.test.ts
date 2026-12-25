import { describe, expect, it } from 'vitest'
import { missChallenge, nextChallenge, solveChallenge, startRun } from '@chess-openings/domain'
import { messagesFor } from '@/i18n/messages'
import { tellImpossible, tellShut, tellSquare, tellStatus, tellWrong, tellWrongMove } from '../challenge-words'
import { impossibleReason, moveByHand, squareReason, wrongReason } from '../challenge-proof'
import { clearKeptRun, markDrawings, newRun, readKeptRun, runMarks, saveKeptRun } from '../challenge-run'

function memory() {
  const kept = new Map<string, string>()
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }
}

describe('the run a tab keeps', () => {
  it('comes back to the same challenge under the same id, and is forgotten once saved', () => {
    const storage = memory()
    const kept = newRun(missChallenge(nextChallenge(solveChallenge(startRun(3)))))
    saveKeptRun(storage, 'ex', kept)
    expect(readKeptRun(storage, 'ex', 3)).toEqual(kept)
    // The lesson changed meanwhile.
    expect(readKeptRun(storage, 'ex', 4)).toBeNull()
    clearKeptRun(storage, 'ex')
    expect(readKeptRun(storage, 'ex', 3)).toBeNull()
    storage.setItem('casa-philidor:challenge-run:ex', '{broken')
    expect(readKeptRun(storage, 'ex', 3)).toBeNull()
  })

  it('shows one mark per challenge', () => {
    const run = nextChallenge(solveChallenge(missChallenge(startRun(3))))
    expect(runMarks(run)).toEqual(['helped', 'now', 'empty'])
    expect(runMarks(solveChallenge(run))).toEqual(['helped', 'clean', 'empty'])
  })

  it('reads the marks of the PGN', () => {
    expect(markDrawings({ arrows: ['Ga1a8'], circles: ['Rg8', 'e4'] })).toEqual([
      { from: 'a1', to: 'a8', ink: 'green' },
      { from: 'g8', ink: 'red' },
      { from: 'e4', ink: 'green' },
    ])
  })
})

describe('what the screen says', () => {
  const t = messagesFor('pt').challenge
  const CORRIDOR = '6k1/5ppp/8/8/8/8/5PPP/R2R2K1 w - - 0 1'
  const WINDOW = '6k1/5pp1/7p/8/8/8/5PPP/3R2K1 w - - 0 1'

  it('says who shuts the squares of a mate, and names them only to the screen reader', () => {
    const mate = moveByHand(CORRIDOR, 'a1', 'a8')!
    expect(tellShut(t, 'pt', mate.after)).toEqual({
      said: 'Uma torre fecha as casas marcadas. As próprias peças dele ocupam as outras.',
      where: 'A torre de a8 fecha f8 e h8. As próprias peças dele fecham f7, g7 e h7.',
      drawings: [],
    })
    expect(tellStatus(messagesFor('en').challenge, 'en', 'mate', mate.after).said).toBe("It is mate. A rook covers the marked squares. The king's own pieces stand on the others.")
    expect(tellShut(t, 'pt', '1R2k3/R7/8/8/8/8/6K1/8 b - - 0 1').said).toBe('As torres fecham as casas marcadas.')
    expect(tellShut(t, 'pt', '6k1/6Q1/5K2/8/8/8/8/8 b - - 0 1').said).toBe('A dama e o rei fecham as casas marcadas.')
    expect(tellShut(t, 'pt', '6rk/5Npp/8/8/8/8/8/6K1 b - - 0 1').said).toBe('As próprias peças dele ocupam as casas em volta.')
  })

  it('says why, and marks one square', () => {
    const flees = moveByHand(WINDOW, 'd1', 'd8')!
    expect(tellWrong(t, flees.after, wrongReason('mate', flees))).toEqual({ said: 'É xeque, mas o rei foge para a casa marcada.', where: 'Casa: h7.', drawings: [{ from: 'h7', ink: 'red' }] })
    const loses = moveByHand('2b3k1/1p3ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', 'b1', 'b7')!
    expect(tellWrong(t, loses.after, wrongReason('safe-capture', loses))).toEqual({
      said: 'A peça está defendida: você ganha um peão e perde a torre.',
      where: 'O bispo de c8. Casa: b7.',
      drawings: [{ from: 'c8', to: 'b7', ink: 'red' }],
    })
    expect(tellImpossible(t, impossibleReason(CORRIDOR, 'a1', 'b2')!).said).toBe('A torre anda só em linha reta: para a frente, para trás e para os lados.')
    expect(tellImpossible(t, impossibleReason(CORRIDOR, 'd1', 'h1')!)).toEqual({ said: 'Tem uma peça no caminho.', where: 'Casa: g1.', drawings: [{ from: 'g1', ink: 'red' }] })
  })

  it('says where to look when the request was only "your turn"', () => {
    const quiet = moveByHand(CORRIDOR, 'a1', 'a2')!
    const look = 'Há coisa melhor. Procure nesta ordem: mate, peça de graça, peça sua em perigo.'
    expect(tellWrongMove(t, { ask: 'Sua vez.', rule: null }, quiet).said).toBe(look)
    expect(tellWrongMove(t, { ask: 'Sua vez.', rule: 'mate' }, quiet).said).toBe(look)
    expect(tellWrongMove(t, { ask: 'Dê o mate.', rule: 'mate' }, quiet).said).toBe('Esse lance não ataca o rei.')
    // What the move did is still said: it names nothing the student should have looked for.
    expect(tellWrongMove(t, { ask: 'Sua vez.', rule: 'mate' }, moveByHand(WINDOW, 'd1', 'd8')!).said).toBe('É xeque, mas o rei foge para a casa marcada.')
  })

  it('shows which piece it is only when another one looks the same', () => {
    // One rook gets in the way; with a second one elsewhere, the arrow says which.
    const one = moveByHand('6k1/5ppp/4r3/8/8/8/8/3R2K1 w - - 0 1', 'd1', 'd8')!
    expect(tellWrong(t, one.after, wrongReason('mate', one))).toMatchObject({ said: 'É xeque, mas a torre entra na frente, na casa marcada.', drawings: [{ from: 'e8', ink: 'red' }] })
    const two = moveByHand('6k1/5ppp/4r3/8/8/8/r7/3R2K1 w - - 0 1', 'd1', 'd8')!
    const told = tellWrong(t, two.after, wrongReason('mate', two))
    expect(told.said).toBe('É xeque, mas uma torre entra na frente, na casa marcada.')
    expect(told.drawings).toEqual([{ from: 'e6', to: 'e8', ink: 'red' }])
  })

  it('answers a wrong square with a mark on it', () => {
    const fen = '4k3/8/8/8/8/8/3r4/6K1 w - - 0 1'
    const tell = (square: 'f2' | 'g3') => tellSquare(t, fen, square, squareReason(fen, 'king-flights', square))
    expect(tell('f2')).toEqual({ said: 'O rei não pode ir aí: a torre ataca essa casa.', where: 'A torre de d2. Casa: f2.', drawings: [{ from: 'f2', ink: 'red' }] })
    expect(tell('g3')).toEqual({ said: 'O rei anda só uma casa por vez.', where: 'Casa: g3.', drawings: [{ from: 'g3', ink: 'red' }] })
  })

  it('never names a square on the screen, in any language', () => {
    const texts = (value: unknown): string[] => (typeof value === 'string' ? [value] : Object.values(value as object).flatMap(texts))
    for (const locale of ['pt', 'en', 'es'] as const) {
      const c = messagesFor(locale).challenge
      expect(texts([c.wrong, c.right, c.impossible, c.play, c.shuts, c.ownPieces]).filter((text) => /\{(at|from|to|square)\}|\b[a-h][1-8]\b/.test(text))).toEqual([])
    }
  })
})
