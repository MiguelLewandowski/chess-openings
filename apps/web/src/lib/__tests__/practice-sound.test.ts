import { afterEach, describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { useGameStore, type SetupOptions } from '@/store/GameStore'
import { practiceSound, type PracticeSound } from '../sound-cues'

// The sounds are read from the store's own changes, so the store plays the lines here.
const initial = useGameStore.getState()
const START = new Chess().fen()
const LINE = (() => {
  const game = new Chess()
  return ['e4', 'e5', 'Nf3'].map((san, i) => {
    game.move(san)
    return { id: `m${i}`, parentId: i === 0 ? null : `m${i - 1}`, san, fen: game.fen(), isOpponentResponse: i % 2 === 1 }
  })
})()

function hear(options: SetupOptions, act: () => void): (PracticeSound | null)[] {
  useGameStore.getState().setupExercise(START, LINE, { exerciseId: 'line', ...options })
  const heard: (PracticeSound | null)[] = []
  const stop = useGameStore.subscribe((next, prev) => heard.push(practiceSound(next, prev)))
  act()
  stop()
  return heard
}

const play = (from: string, to: string) => useGameStore.getState().handlePlayerMove(from, to)
const reply = () => useGameStore.getState().commitOpponentMove()

afterEach(() => useGameStore.setState(initial, true))

describe('practiceSound', () => {
  it('answers each move of the practice and closes the line', () => {
    const heard = hear({ mode: 'practice' }, () => {
      play('a2', 'a4')
      play('e2', 'e4')
      reply()
      play('g1', 'f3')
    })
    expect(heard).toEqual([
      { answer: 'wrong', combo: 0, finish: null },
      { answer: 'correct', combo: 1, finish: null },
      { answer: null, combo: 1, finish: null },
      { answer: 'correct', combo: 2, finish: 'complete' },
    ])
  })

  it('keeps the line along the arrow silent: only the pieces sound', () => {
    const heard = hear({ mode: 'watch' }, () => {
      play('a2', 'a4')
      play('e2', 'e4')
      reply()
      useGameStore.getState().playNextMove()
    })
    expect(heard).toEqual([null, null, null, null])
  })
})
