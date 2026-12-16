import { describe, it, expect } from 'vitest'
import type { MistakeSourceGame } from '@chess-openings/domain'
import { candidatePlies, confirmMistake, gamePositions, platformEvaluations } from '../mistake-finder'
import { findMistakes, type MistakeEngine } from '../mistake-analysis'
import type { Evaluation } from '../eval-bar'
import type { Candidate } from '../sparring-bot'

// Golden fixture: 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.Qf3?? — White had 4.Qxf7# and played Qf3 (ply 6).
const MISSED_MATE = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qf3', 'd6']
const game = (over: Partial<MistakeSourceGame> = {}): MistakeSourceGame => ({
  id: 'g1',
  url: 'https://lichess.org/g1',
  playedAt: '2026-12-15T10:00:00Z',
  speed: 'blitz',
  playerColor: 'white',
  moves: MISSED_MATE,
  evals: null,
  ...over,
})

const cp = (value: number): Evaluation => ({ kind: 'cp', cp: value })
const MATE_FOR_WHITE: Evaluation = { kind: 'mate', winner: 'white', moves: 1 }

// A fake engine reading from tables keyed by the ply of the position.
function engineFor(positions: string[], evals: Record<number, Evaluation>, best: Record<number, Candidate[]>): MistakeEngine & { calls: number } {
  const engine = {
    calls: 0,
    analyze: async (fen: string) => {
      engine.calls++
      return evals[positions.indexOf(fen)] ?? cp(20)
    },
    candidates: async (fen: string) => best[positions.indexOf(fen)] ?? [{ move: 'a2a3', score: 0 }, { move: 'a2a4', score: 0 }],
  }
  return engine
}

describe('platformEvaluations', () => {
  it('should read entry i as the position after ply i', () => {
    const positions = gamePositions(['e4', 'e5'])!
    const evals = platformEvaluations([{ cp: 30, mate: null, best: null }, { cp: 25, mate: null, best: null }], positions)
    expect(evals).toEqual([cp(20), cp(30), cp(25)])
  })

  it('should give up on a game analysed only in part', () => {
    const positions = gamePositions(['e4', 'e5', 'Nf3'])!
    expect(platformEvaluations([{ cp: 30, mate: null, best: null }], positions)).toBeNull()
    expect(platformEvaluations(null, positions)).toBeNull()
  })
})

describe('finding the student\'s mistakes', () => {
  it('should find the golden missed mate and name it with the board rules', async () => {
    const positions = gamePositions(MISSED_MATE)!
    const engine = engineFor(positions.fens, { 6: MATE_FOR_WHITE, 7: cp(10) }, { 6: [{ move: 'h5f7', score: 99_999 }, { move: 'd2d3', score: 30 }] })
    const result = await findMistakes([game()], engine, () => undefined)
    expect(result.mistakes).toEqual([expect.objectContaining({ gameId: 'g1', ply: 6, bestMove: 'h5f7', kind: 'missed-mate' })])
  })

  it('should use the platform\'s analysis instead of the quick pass when the game has one', async () => {
    const positions = gamePositions(MISSED_MATE)!
    const evals = MISSED_MATE.map((_, i) => (i === 5 ? { cp: null, mate: 1, best: null } : { cp: 10, mate: null, best: null }))
    const engine = engineFor(positions.fens, {}, { 6: [{ move: 'h5f7', score: 99_999 }, { move: 'd2d3', score: 30 }] })
    const result = await findMistakes([game({ evals })], engine, () => undefined)
    expect(engine.calls).toBe(0)
    expect(result.mistakes.map((m) => m.ply)).toEqual([6])
  })

  it('should drop a move with no clear better answer (known broken case)', () => {
    const positions = gamePositions(MISSED_MATE)!
    const [candidate] = candidatePlies('white', [cp(20), cp(20), cp(20), cp(20), cp(20), cp(20), cp(20), cp(-400)])
    expect(candidate.ply).toBe(6)
    // Two moves about as good: the card would refuse a fine answer.
    expect(confirmMistake(game(), positions, candidate, [{ move: 'd2d3', score: 30 }, { move: 'b1c3', score: 25 }])).toBeNull()
    // The engine's best is the move played: no mistake at all.
    expect(confirmMistake(game(), positions, candidate, [{ move: 'h5f3', score: 30 }, { move: 'b1c3', score: -300 }])).toBeNull()
  })

  it('should not judge the opponent\'s moves', () => {
    // Black's 2...Nc6 (ply 3) "loses" a lot here, but the student has White.
    expect(candidatePlies('white', [cp(20), cp(20), cp(20), cp(20), cp(600)])).toEqual([])
    expect(candidatePlies('black', [cp(20), cp(20), cp(20), cp(20), cp(600)]).map((c) => c.ply)).toEqual([3])
  })

  it('should stop when asked and keep what it found', async () => {
    const positions = gamePositions(MISSED_MATE)!
    const engine = engineFor(positions.fens, {}, {})
    let asked = 0
    const result = await findMistakes([game(), game({ id: 'g2' })], engine, () => undefined, () => ++asked > 3)
    expect(result.stopped).toBe(true)
  })
})
