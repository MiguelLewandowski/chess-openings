import { describe, expect, it } from 'vitest'
import { missChallenge, nextChallenge, solveChallenge, startRun, type Challenge, type ChallengeRun } from '@chess-openings/domain'
import { answeredBefore, heldAnswer } from '../challenge-look-back'
import { newRun, readKeptRun, saveKeptRun, type Seen } from '../challenge-run'

const move = (fen: string, ask = 'Prenda o rei.') => ({ kind: 'move', fen, ask }) as Challenge
const FENS = ['a w', 'b w', 'c w'].map((fen) => move(fen))
const held = (run: ChallengeRun, challenges: Challenge[], place: number, said = '') => heldAnswer(run, challenges, place, said)
const seen: Seen = { fen: 'a', lastMove: null, said: 'É mate.' }
const solve = (run: ChallengeRun) => nextChallenge(solveChallenge(run))

describe('looking back at answered challenges', () => {
  it('reaches the answered ones, never the one on screen or one still to come', () => {
    const run = solve(solve(startRun(3)))
    expect(answeredBefore(run, [seen, seen, null])).toEqual([0, 1])
    expect(answeredBefore(startRun(3), [null, null, null])).toEqual([])
  })

  it('hides the answer of a missed one until its second time is done', () => {
    let run = solve(missChallenge(startRun(3)))
    expect(held(run, FENS, 0)).toBe('again')
    run = solve(run)
    expect(held(run, FENS, 1)).toBeNull()
    run = solve(run)
    // The second round asks it now: it is the one on screen.
    expect(answeredBefore(run, [seen, seen, seen])).toEqual([1, 2])
    expect(held(run, FENS, 0)).toBe('again')
    run = solve(run)
    expect(answeredBefore(run, [seen, seen, seen])).toEqual([0, 1, 2])
    expect(held(run, FENS, 0)).toBeNull()
  })

  it('hides the answer about the very position asked now, until it is answered', () => {
    const twice = [move('a w'), move('a b'), move('c w')]
    const run = solve(startRun(3))
    expect(held(run, twice, 0)).toBe('answer')
    expect(held(solveChallenge(run), twice, 0)).toBeNull()
  })

  it('hides words that name every square asked for now, in the question or in the answer', () => {
    const asked = { kind: 'squares', fen: 'z w', ask: 'Quais casas?', squares: ['d4', 'f7'] } as Challenge
    const run = solve(startRun(2))
    expect(held(run, [move('a w', 'Olhe f7, depois d4.'), asked], 0)).toBe('answer')
    expect(held(run, [move('a w'), asked], 0, 'Primeiro f7, depois d4.')).toBe('answer')
    expect(held(run, [move('a w'), asked], 0, 'Olhe f7.')).toBeNull()
    expect(held(solveChallenge(run), [move('a w', 'Olhe f7, depois d4.'), asked], 0)).toBeNull()
  })

  it('is kept over a reload, and a damaged copy costs only the look back', () => {
    const kept = new Map<string, string>()
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: () => {} }
    const run = { ...newRun(solve(startRun(3))), seen: [seen, null, null] }
    saveKeptRun(storage, 'ex', run)
    expect(readKeptRun(storage, 'ex', 3)).toEqual(run)
    saveKeptRun(storage, 'ex', { ...run, seen: [{ fen: 1 }, null, null] as never })
    expect(readKeptRun(storage, 'ex', 3)).toEqual({ ...run, seen: [null, null, null] })
  })
})
