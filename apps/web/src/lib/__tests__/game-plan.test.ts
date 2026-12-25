import { describe, expect, it } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { ChessWrapper } from '@/lib/chess'
import { planNow, planParam, readPlan, stepWords } from '../game-plan'
import { plyAfter, type Ply } from '../sparring'

const game = (...moves: string[]): Ply[] =>
  moves.reduce<Ply[]>((plies, uci) => [...plies, plyAfter(plies[plies.length - 1].fen, uci)!], [{ fen: ChessWrapper.STARTING_FEN, san: null, uci: null, lastMove: null }])

describe('the plan a game is opened with', () => {
  it('goes in the address as moves and comes back the same', () => {
    const steps = [{ san: 'O-O' }, { san: 'Re1' }, { san: 'Nbd2' }]
    expect(readPlan(planParam(steps))).toEqual(['O-O', 'Re1', 'Nbd2'])
    expect(readPlan('Qxh7+,exd8=Q#')).toEqual(['Qxh7+', 'exd8=Q#'])
  })

  it('is nothing when the address has anything but up to three moves', () => {
    for (const param of [undefined, '', 'O-O,hello', 'O-O,Re1,', 'e4,d4,Nf3,O-O', '<b>e4</b>']) expect(readPlan(param)).toEqual([])
  })

  it('marks a step once the student put that piece there, by whatever road', () => {
    const plan = ['Nbd2', 'd4', 'O-O']
    expect(planNow(plan, game('d2d3', 'd7d5', 'b1d2'), 'white').steps.map((s) => s.done)).toEqual([true, false, false])
    // The other side playing d4 is not the student playing it.
    expect(planNow(['d4'], game('e2e3', 'd7d5', 'a2a3', 'd5d4'), 'white').steps[0].done).toBe(false)
    expect(planNow(['O-O'], game('g1f3', 'a7a6', 'g2g3', 'b7b6', 'f1g2', 'c7c6', 'e1g1'), 'white').steps[0].done).toBe(true)
    expect(planNow(['d5'], game('a2a3', 'd7d5'), 'black').steps[0].done).toBe(true)
  })

  it('gives the place back to the moves on a phone: every step done, or six turns played', () => {
    expect(planNow(['e4', 'Nf3'], game('e2e4', 'e7e5'), 'white').onPhone).toBe(true)
    expect(planNow(['e4', 'Nf3'], game('e2e4', 'e7e5', 'g1f3'), 'white').onPhone).toBe(false)
    const walk = ['a2a3', 'a7a6', 'b2b3', 'b7b6', 'c2c3', 'c7c6', 'd2d3', 'd7d6', 'e2e3', 'e7e6', 'f2f3']
    expect(planNow(['Nd2'], game(...walk.slice(0, 9)), 'white').onPhone).toBe(true)
    expect(planNow(['Nd2'], game(...walk), 'white').onPhone).toBe(false)
    expect(planNow([], game('e2e4'), 'white').onPhone).toBe(false)
  })

  it('is written in the words of each language', () => {
    const say = (san: string, locale: 'pt' | 'en' | 'es') => stepWords(san, messagesFor(locale).chess.sparring.game.plan, locale)
    expect(['O-O', 'Re1+', 'Nbd2'].map((san) => say(san, 'pt'))).toEqual(['roque', 'torre para e1', 'cavalo de b para d2'])
    expect(['O-O', 'Re1', 'Bxf7+'].map((san) => say(san, 'en'))).toEqual(['castle', 'rook to e1', 'bishop takes on f7'])
    expect(['O-O-O', 'Re1', 'c3'].map((san) => say(san, 'es'))).toEqual(['enroque largo', 'torre a e1', 'peón a c3'])
  })
})
