import { afterEach, describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { toOffer, useGameStore, type Deviation, type ExerciseMove, type GameState } from '@/store/GameStore'
import { deviationOf, otherReplies, pathTo } from '../lesson-steps'

// Another reply the other side has, driven through the store's actions as the screen does.

const START = new Chess().fen()
const initial = useGameStore.getState()
const store = () => useGameStore.getState()
afterEach(() => useGameStore.setState(initial, true))

// 1.d4 d5 2.Bf4 Nf6 3.e3 is the line; Black may also answer 2...c5 or 2...e6.
const LINE = ['d4', 'd5', 'Bf4', 'Nf6', 'e3']
const C5 = ['d4', 'd5', 'Bf4', 'c5', 'e3', 'Nc6', 'Nf3']
const E6 = ['d4', 'd5', 'Bf4', 'e6', 'Nf3']

function treeOf(paths: string[][], shares: Record<string, number> = {}): ExerciseMove[] {
  const moves: ExerciseMove[] = []
  for (const sans of paths) {
    const game = new Chess()
    let parentId: string | null = null
    for (const san of sans) {
      const isOpponentResponse = game.turn() === 'b'
      game.move(san)
      const id: string = `${parentId ?? ''}/${san}`
      if (!moves.some((move) => move.id === id)) moves.push({ id, parentId, san, fen: game.fen(), isOpponentResponse, share: shares[san] ?? null, coachInsights: null, visualMarkers: null })
      parentId = id
    }
  }
  return moves
}

// The new reply is the fourth move of each.
const NEW_C5: Deviation = { path: C5, reply: 4 }

const TREE = treeOf([LINE, E6, C5], { Nf6: 0.5, e6: 0.1, c5: 0.3 })
const path = () => pathTo(store().exerciseMoves, store().currentNodeId)

function toTheEnd(deviation: Deviation | null) {
  store().setupExercise(START, TREE, { step: 'play', deviation })
  while (store().status !== 'completed') store().playNextMove()
}

function followed() {
  while (store().status === 'thinking') store().commitOpponentMove()
  while (store().status !== 'completed') store().playNextMove()
}

describe('the replies of the other side', () => {
  it('finds where a way leaves the line', () => {
    expect(deviationOf(TREE, C5)?.san).toBe('c5')
    expect(deviationOf(TREE, LINE)).toBeUndefined()
  })

  it('lists the others from the most common, each to its end, and leaves out one with no answer', () => {
    const tree = [...TREE, ...treeOf([['d4', 'd5', 'Bf4', 'a6']]).slice(-1)]
    const reply = tree.find((move) => move.san === 'Nf6')!
    expect(otherReplies(tree, reply).map((other) => other.path)).toEqual([C5, E6])
  })
})

describe('the reply offered at the end of the line', () => {
  it('is asked about before the line from memory, and refuses moves meanwhile', () => {
    toTheEnd(NEW_C5)
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'offer', status: 'completed' })
    expect(path()).toEqual(LINE)
    expect(store().handlePlayerMove('g8', 'f6')).toBe(false)
  })

  it('is not asked about when there is none', () => {
    toTheEnd(null)
    store().playNextMove()
    expect(store().step).toBe('play')
  })

  it('goes back move by move and plays the reply by itself', () => {
    toTheEnd(NEW_C5)
    store().playNextMove()
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'branch', status: 'thinking' })
    expect(path()).toEqual(LINE)
    const seen: string[][] = []
    while (store().status === 'thinking') {
      store().commitOpponentMove()
      seen.push(path())
    }
    expect(seen).toEqual([LINE.slice(0, 4), LINE.slice(0, 3), C5.slice(0, 4)])
    expect(store()).toMatchObject({ status: 'idle', rewind: null })
  })

  it('jumps to where the reply begins at the button', () => {
    toTheEnd(NEW_C5)
    store().playNextMove()
    store().playNextMove()
    store().playNextMove()
    expect(path()).toEqual(C5.slice(0, 3))
    expect(store()).toMatchObject({ status: 'thinking', rewind: null })
  })

  it('counts as shown only at its end, once, and is not offered again', () => {
    toTheEnd(NEW_C5)
    store().playNextMove()
    store().playNextMove()
    expect(store().shown).toEqual([])
    followed()
    expect(path()).toEqual(C5)
    expect(store().shown).toEqual([C5])
    expect(toOffer(store())).toBeNull()
    store().playPreviousMove()
    followed()
    expect(store().shown).toEqual([C5])
  })
})

describe('another reply opened in the middle of the line', () => {
  it('goes back to the same move of the line', () => {
    store().setupExercise(START, TREE, { step: 'play' })
    while (path().length < 4) store().playNextMove()
    store().openBranch(C5)
    followed()
    expect(path()).toEqual(C5)
    store().backToLine()
    expect(store()).toMatchObject({ step: 'play', aside: null, startNodeId: null })
    expect(path()).toEqual(LINE.slice(0, 4))
    store().playNextMove()
    expect(path()).toEqual(LINE)
  })
})

describe('a reload in the middle of another reply', () => {
  it('opens the reply where it was, with what had been shown', () => {
    store().setupExercise(START, TREE, { step: 'play', deviation: NEW_C5 })
    store().resumeRun({ exerciseId: 'ex', step: 'branch', path: C5.slice(0, 5), mistakes: 0, pieceHints: 0, revealedMoves: 0, missed: [], helped: [], combo: 0, bestCombo: 0, hintLevel: 0, startedAt: 1, completion: null, shown: [E6] })
    expect(store()).toMatchObject({ step: 'branch', shown: [E6] })
    expect(path()).toEqual(C5.slice(0, 5))
    followed()
    expect(store().shown).toEqual([E6, C5])
  })
})

// The line from memory; `slip`: a wrong move tried before the last one.
function fromMemory(after: GameState['after'], { slip = false, questions = {}, deviation = NEW_C5 as Deviation | null } = {}) {
  store().setupExercise(START, TREE, { step: 'recall', coached: true, deviation, after, questions })
  store().handlePlayerMove('d2', 'd4')
  store().commitOpponentMove()
  store().handlePlayerMove('c1', 'f4')
  store().commitOpponentMove()
  if (slip) store().handlePlayerMove('a2', 'a3')
  store().handlePlayerMove('e2', 'e3')
  store().endLine()
}
const E3 = TREE.find((move) => move.id.endsWith('Nf6/e3'))!

describe('what comes after the line from memory', () => {
  it('is the end when the student had just seen the line', () => {
    fromMemory(null)
    expect(store()).toMatchObject({ step: 'recall', status: 'completed', todo: [] })
  })

  it('is the reply not seen yet, on the day of the line, and then the end', () => {
    fromMemory('review')
    expect(store()).toMatchObject({ step: 'offer', todo: [NEW_C5] })
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'branch', aside: { step: 'recall' } })
    followed()
    expect(store().shown).toEqual([C5])
    store().backToLine()
    expect(store()).toMatchObject({ step: 'recall', status: 'completed', todo: [], aside: null })
    expect(path()).toEqual(LINE)
  })

  it('is the end when the review did not go well: nothing new on top of that', () => {
    store().setupExercise(START, TREE, { step: 'recall', coached: true, deviation: NEW_C5, after: 'review' })
    store().handlePlayerMove('a2', 'a3')
    store().handlePlayerMove('h2', 'h3')
    store().handlePlayerMove('d2', 'd4')
    store().commitOpponentMove()
    store().handlePlayerMove('a2', 'a3')
    store().handlePlayerMove('c1', 'f4')
    store().commitOpponentMove()
    store().handlePlayerMove('a2', 'a3')
    store().handlePlayerMove('e2', 'e3')
    store().endLine()
    expect(store()).toMatchObject({ step: 'recall', todo: [] })
  })

  it('asks again first the question that got away, for who said they knew the line', () => {
    fromMemory('known', { slip: true, questions: { [E3.fen]: null } })
    expect(store()).toMatchObject({ step: 'offer', todo: [{ ask: E3.id }, NEW_C5] })
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'train', training: [E3.id] })
    expect(path()).toEqual(LINE.slice(0, 4))
    store().handlePlayerMove('e2', 'e3')
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'offer', todo: [NEW_C5], trained: [E3.id] })
    store().declineOffer()
    expect(store()).toMatchObject({ step: 'recall', status: 'completed', todo: [] })
  })

  it('goes on through a reply already seen to the new one', () => {
    const deep = [...TREE, ...treeOf([[...C5.slice(0, 5), 'e6', 'Nf3']])].filter((move, index, all) => all.findIndex((m) => m.id === move.id) === index)
    store().setupExercise(START, deep, { step: 'play', deviation: { path: [...C5.slice(0, 5), 'e6', 'Nf3'], reply: 6 }, shown: [C5] })
    while (store().status !== 'completed') store().playNextMove()
    store().playNextMove()
    store().playNextMove()
    const seen: string[][] = []
    while (store().status === 'thinking') {
      store().commitOpponentMove()
      seen.push(path())
    }
    expect(seen.at(-2)).toEqual(C5.slice(0, 5))
    expect(seen.at(-1)).toEqual([...C5.slice(0, 5), 'e6'])
    expect(store().status).toBe('idle')
  })
})
