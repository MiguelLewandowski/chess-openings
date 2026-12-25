import { describe, expect, it } from 'vitest'
import { missChallenge, nextChallenge, solveChallenge, startRun } from '@chess-openings/domain'
import { messagesFor } from '@/i18n/messages'
import { drawReason, sayImpossible, sayShut, sayStatus, sayWrong } from '../challenge-words'
import { impossibleReason, moveByHand, wrongReason } from '../challenge-proof'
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

  it('names who shuts each square of a mate', () => {
    const mate = moveByHand(CORRIDOR, 'a1', 'a8')!
    expect(sayShut(t, 'pt', mate.after)).toBe('A torre de a8 fecha f8 e h8. As próprias peças dele fecham f7, g7 e h7.')
    expect(sayStatus(messagesFor('en').challenge, 'en', 'mate', mate.after)).toBe('It is mate. The rook on a8 covers f8 and h8. Its own pieces block f7, g7, and h7.')
  })

  it('says why, with the arrow of the way out', () => {
    const reason = wrongReason('mate', moveByHand(WINDOW, 'd1', 'd8')!)
    expect(sayWrong(t, reason)).toBe('É xeque, mas o rei foge para h7.')
    expect(drawReason(reason)).toEqual([{ from: 'g8', to: 'h7', ink: 'red' }])
    expect(sayWrong(t, wrongReason('safe-capture', moveByHand('2b3k1/1p3ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', 'b1', 'b7')!))).toBe('A peça está defendida: você ganha um peão e perde a torre.')
    expect(sayImpossible(t, impossibleReason(CORRIDOR, 'a1', 'b2')!)).toBe('A torre anda só em linha reta: para a frente, para trás e para os lados.')
  })
})
