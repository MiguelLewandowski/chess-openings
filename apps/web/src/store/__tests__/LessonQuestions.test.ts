import { Chess } from 'chess.js'
import { beforeEach, describe, expect, it } from 'vitest'
import { isAsking } from '@/lib/lesson-steps'
import { isRefuted, useGameStore, type ExerciseMove } from '@/store/GameStore'

const START = new Chess().fen()
const store = () => useGameStore.getState()

// 1.e4 e5 2.Nf3 Nc6 3.Bb5. At the second move 2.a3 has a known answer and 2.Bc4 is as good as the book's.
const LINE = (() => {
  const game = new Chess()
  return ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'].map((san, i): ExerciseMove => {
    game.move(san)
    return {
      id: `m${i}`,
      parentId: i === 0 ? null : `m${i - 1}`,
      san,
      fen: game.fen(),
      isOpponentResponse: i % 2 === 1,
      coachInsights: { comment: `sobre ${san}` },
      visualMarkers: null,
      ...(san === 'Nf3' && {
        alternatives: { also: [{ san: 'Bc4', share: 0.2 }], miss: [{ san: 'a3', share: 0.1, loss: 80, line: ['d5', 'exd5'], why: 'as pretas tomam o centro.' }] },
      }),
    }
  })
})()
const NF3 = LINE[2].fen

const costs = () => {
  const { mistakes, pieceHints, revealedMoves, combo, missed, helped } = store()
  return { mistakes, pieceHints, revealedMoves, combo, missed, helped }
}
const FREE = { mistakes: 0, pieceHints: 0, revealedMoves: 0, combo: 0, missed: [], helped: [] }

describe('a question in the middle of the line', () => {
  beforeEach(() => {
    store().setupExercise(START, LINE, { step: 'play', coached: true, questions: { [NF3]: null } })
    store().handlePlayerMove('e2', 'e4')
    store().playNextMove()
  })

  it('asks at its move and nowhere else', () => {
    expect(isAsking(store())).toBe(true)
    store().handlePlayerMove('g1', 'f3')
    expect(store()).toMatchObject({ currentNodeId: 'm2', status: 'waiting', found: true })
    store().playNextMove()
    expect(isAsking(store())).toBe(false)
  })

  it('does not play itself with the arrow button', () => {
    store().playNextMove()
    expect(store().currentNodeId).toBe('m1')
  })

  it('shows the answer to a move that does not work, and goes back to the position', () => {
    expect(store().handlePlayerMove('a2', 'a3')).toBe(false)
    expect(isRefuted(store())).toBe(true)
    expect(store().refutation).toMatchObject({ san: 'a3', reply: { san: 'd5', squares: ['d7', 'd5'] }, why: 'as pretas tomam o centro.' })
    // The board belongs to the answer until the student goes back.
    expect(store().handlePlayerMove('g1', 'f3')).toBe(false)
    store().tryAgain()
    expect(isRefuted(store())).toBe(false)
    expect(store()).toMatchObject({ currentNodeId: 'm1', tried: ['a3'] })
    expect(store().handlePlayerMove('g1', 'f3')).toBe(true)
    expect(store()).toMatchObject({ refutation: null, tried: [] })
  })

  it('costs nothing: neither the tries nor the hints', () => {
    store().handlePlayerMove('a2', 'a3')
    store().tryAgain()
    store().requestHint()
    store().requestHint()
    expect(store().hintLevel).toBe(2)
    store().playNextMove()
    expect(store()).toMatchObject({ currentNodeId: 'm2', found: false })
    expect(costs()).toEqual(FREE)
  })

  it('gives the first hint by itself after two misses, and the arrow after two moves as good', () => {
    store().handlePlayerMove('h2', 'h3')
    expect(store().refutation).toBeNull()
    store().handlePlayerMove('b2', 'b3')
    expect(store().hintLevel).toBe(1)
    store().handlePlayerMove('f1', 'c4')
    store().handlePlayerMove('f1', 'c4')
    expect(store().hintLevel).toBe(2)
  })

  it('is not asked again when the student goes back to it', () => {
    store().handlePlayerMove('g1', 'f3')
    store().playPreviousMove()
    expect(store().currentNodeId).toBe('m1')
    expect(isAsking(store())).toBe(false)
  })
})

describe('from memory', () => {
  beforeEach(() => {
    store().setupExercise(START, LINE, { step: 'recall', coached: true })
    store().handlePlayerMove('e2', 'e4')
    store().commitOpponentMove()
  })

  it('shows the answer too, and counts the mistake', () => {
    store().handlePlayerMove('a2', 'a3')
    expect(isRefuted(store())).toBe(true)
    expect(costs()).toMatchObject({ mistakes: 1, missed: [{ move: 2, played: 'a3' }] })
  })

  it('trains the moves that got away after the end, and records none of it', () => {
    store().handlePlayerMove('a2', 'a3')
    store().tryAgain()
    store().handlePlayerMove('g1', 'f3')
    store().commitOpponentMove()
    store().handlePlayerMove('f1', 'b5')
    expect(store().status).toBe('completed')
    const cost = costs()

    store().train()
    expect(store()).toMatchObject({ step: 'train', currentNodeId: 'm1', status: 'idle' })
    store().handlePlayerMove('h2', 'h3')
    store().handlePlayerMove('g1', 'f3')
    expect(store()).toMatchObject({ status: 'waiting', currentNodeId: 'm2' })
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'recall', status: 'completed', currentNodeId: 'm4', trained: ['m2'] })
    expect(costs()).toEqual(cost)
  })
})

// 1.Qc7 leaves the king without a move: there is no reply to show, only why.
describe('a move that ends the game', () => {
  const CORNER = 'k7/8/8/1K6/8/8/8/2Q5 w - - 0 1'
  const why = 'Afoga o rei preto: é empate.'
  const mate = (() => {
    const game = new Chess(CORNER)
    return ['Kb6', 'Kb8', 'Qc7+'].map((san, i): ExerciseMove => {
      game.move(san)
      return { id: `q${i}`, parentId: i === 0 ? null : `q${i - 1}`, san, fen: game.fen(), isOpponentResponse: i === 1, coachInsights: null, visualMarkers: null, alternatives: i === 0 ? { also: [], miss: [{ san: 'Qc7', share: 0, loss: 10, line: [], why }] } : null }
    })
  })()
  const told = () => {
    store().handlePlayerMove('c1', 'c7')
    expect(isRefuted(store())).toBe(true)
    expect(store().refutation).toMatchObject({ san: 'Qc7', squares: ['c1', 'c7'], reply: null, why })
    store().tryAgain()
    expect(store()).toMatchObject({ status: 'idle', fen: CORNER, currentNodeId: null })
  }

  it('stays on the board with its reason, from memory and in the training after it', () => {
    store().setupExercise(CORNER, mate, { step: 'recall', coached: true })
    told()
    store().handlePlayerMove('b5', 'b6')
    store().commitOpponentMove()
    store().handlePlayerMove('c1', 'c7')
    store().train()
    told()
  })

  it('and in a question of the line', () => {
    store().setupExercise(CORNER, mate, { step: 'play', coached: true, questions: { [mate[0].fen]: null } })
    told()
  })
})

describe('an author\'s card', () => {
  it('stops at each move to be read before the reply', () => {
    store().setupExercise(START, LINE, { coached: true, card: true, intro: 'Como começar?' })
    store().handlePlayerMove('e2', 'e4')
    expect(store()).toMatchObject({ status: 'waiting', found: true })
    store().playNextMove()
    expect(store().status).toBe('thinking')
  })
})
