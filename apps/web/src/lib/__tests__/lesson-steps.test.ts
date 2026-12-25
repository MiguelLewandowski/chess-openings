import { afterEach, describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { isApplied, knownMoveMs, knownInPractice, pathTo, studentSide } from '../lesson-steps'

// The passages between the parts of a lesson, driven through the store's actions as the screen does.

const START = new Chess().fen()
const initial = useGameStore.getState()
const store = () => useGameStore.getState()
afterEach(() => useGameStore.setState(initial, true))

function lineOf(sans: string[], student: 'w' | 'b' = 'w'): ExerciseMove[] {
  const game = new Chess()
  return sans.map((san, i) => {
    const isOpponentResponse = game.turn() !== student
    game.move(san)
    return { id: `m${i + 1}`, parentId: i === 0 ? null : `m${i}`, san, fen: game.fen(), isOpponentResponse, coachInsights: { comment: `sobre ${san}` }, visualMarkers: null }
  })
}

const LONDON = lineOf(['d4', 'd5', 'Bf4', 'e6', 'e3', 'Nf6', 'Nf3'])

describe('a lesson opens by its end', () => {
  it('shows the final position and waits, with no move to play', () => {
    store().setupExercise(START, LONDON, { step: 'open' })
    expect(store()).toMatchObject({ step: 'open', fen: LONDON.at(-1)?.fen, currentNodeId: null, status: 'waiting' })
    store().requestHint()
    store().commitOpponentMove()
    expect(store()).toMatchObject({ step: 'open', pieceHints: 0 })
  })

  it('goes to the first move of the line at the button', () => {
    store().setupExercise(START, LONDON, { step: 'open' })
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'play', fen: START, currentNodeId: null, status: 'idle' })
  })

  it('lets the opponent open a Black line by itself', () => {
    store().setupExercise(START, lineOf(['e4', 'e6', 'd4', 'd5'], 'b'), { step: 'open' })
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'play', playerColor: 'black', status: 'thinking' })
  })
})

describe('the start already practised in another lesson', () => {
  const known = () => store().setupExercise(START, LONDON, { step: 'open', knownMoves: 2 })

  it('plays by itself, move by move, and hands the board over at the first new one', () => {
    known()
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'known', fen: START, status: 'thinking' })
    store().commitOpponentMove()
    expect(store()).toMatchObject({ step: 'known', currentNodeId: 'm1', status: 'thinking' })
    store().commitOpponentMove()
    expect(store()).toMatchObject({ step: 'play', currentNodeId: 'm2', status: 'idle', streak: 0 })
  })

  it('can be skipped', () => {
    known()
    store().playNextMove()
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'play', currentNodeId: 'm2', fen: LONDON[1].fen, status: 'idle' })
  })

  it('is not a stop to go back to: the lesson starts after it', () => {
    known()
    store().playNextMove()
    store().playNextMove()
    store().playPreviousMove()
    expect(store().currentNodeId).toBe('m2')
    store().playNextMove()
    store().playPreviousMove()
    expect(store()).toMatchObject({ currentNodeId: 'm2', status: 'idle' })
  })

  it('never waits for the student to read a move the page says nothing about', () => {
    store().setupExercise(START, LONDON, { step: 'open', knownMoves: 3 })
    store().playNextMove()
    store().playNextMove()
    expect(store()).toMatchObject({ step: 'play', currentNodeId: 'm3', status: 'thinking' })
  })

  it('comes back to its first new move when the line is started over', () => {
    known()
    store().playNextMove()
    store().playNextMove()
    store().playNextMove()
    store().restartExercise()
    expect(store()).toMatchObject({ step: 'play', currentNodeId: 'm2', fen: LONDON[1].fen, status: 'idle' })
  })

  it('takes 350 ms a move, and never more than 2.6 s in all', () => {
    expect(knownMoveMs(4)).toBe(350)
    expect(knownMoveMs(10) * 10).toBe(2600)
    expect(knownMoveMs(20)).toBe(200)
  })
})

describe('the practice of a line with a known start', () => {
  const line = { initialFen: START, moves: LONDON }

  it('starts after what it shares with the line', () => {
    expect(knownInPractice(line, line, 2)).toBe(2)
    expect(knownInPractice(line, { ...line, moves: [LONDON[0]] }, 2)).toBe(2)
    const other = [LONDON[0], { ...LONDON[1], san: 'other' }, ...LONDON.slice(2)]
    expect(knownInPractice(line, { ...line, moves: other }, 2)).toBe(1)
  })

  it("starts a card at its first move, however long the lesson's known start is", () => {
    expect(knownInPractice(null, line, 2)).toBe(0)
  })

  it('starts from its own position when it is another one', () => {
    expect(knownInPractice(line, { ...line, initialFen: '8/8/8/8/8/8/8/K1k5 w - - 0 1' }, 2)).toBe(0)
  })
})

describe('a practice from another position', () => {
  const line = { initialFen: START, moves: LONDON }
  const other = { ...line, initialFen: '8/8/8/4k3/7R/8/8/K5R1 w - - 0 1' }

  it('applies the idea instead of asking for a line from memory', () => {
    expect(isApplied(line, other)).toBe(true)
    expect(isApplied(line, line)).toBe(false)
  })

  it('is not said of an exercise opened by itself, with no line to compare', () => {
    expect(isApplied(null, other)).toBe(false)
  })
})

describe('the side the student plays', () => {
  it('is the one to move, unless the first move is the other side\'s', () => {
    const reply = [{ ...LONDON[0], isOpponentResponse: true }]
    expect(studentSide(START, LONDON)).toBe('white')
    expect(studentSide(START, reply)).toBe('black')
    expect(studentSide(START.replace(' w ', ' b '), LONDON)).toBe('black')
    expect(studentSide(START.replace(' w ', ' b '), reply)).toBe('white')
  })
})

describe('pathTo', () => {
  it('writes the moves that lead to a position, along the branch that was played', () => {
    const branch: ExerciseMove = { ...LONDON[3], id: 'b', parentId: 'm3', san: 'c5' }
    expect(pathTo([...LONDON, branch], 'm4')).toEqual(['d4', 'd5', 'Bf4', 'e6'])
    expect(pathTo([...LONDON, branch], 'b')).toEqual(['d4', 'd5', 'Bf4', 'c5'])
    expect(pathTo(LONDON, null)).toEqual([])
  })
})
