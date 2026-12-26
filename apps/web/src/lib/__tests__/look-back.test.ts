import { afterEach, describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { around, movesBehind, saidAgain } from '../look-back'

// Looking at a move already played, driven through the store's actions as the screen does.

const START = new Chess().fen()
const initial = useGameStore.getState()
const store = () => useGameStore.getState()
afterEach(() => useGameStore.setState(initial, true))

const SAID: Record<string, string> = {
  e4: 'O peão abre o centro.',
  Bc4: 'O bispo olha para f7. Depois o peão vai a d3.',
  Nf6: 'O cavalo ataca e4.',
}
const LINE: ExerciseMove[] = (() => {
  const game = new Chess()
  let parentId: string | null = null
  return ['e4', 'e5', 'Bc4', 'Nf6', 'd3'].map((san) => {
    const isOpponentResponse = game.turn() === 'b'
    game.move(san)
    const move: ExerciseMove = { id: san, parentId, san, fen: game.fen(), isOpponentResponse, coachInsights: SAID[san] ? { comment: SAID[san] } : null, visualMarkers: null }
    parentId = san
    return move
  })
})()
const start = (step: 'play' | 'recall') => store().setupExercise(START, LINE, { exerciseId: 'ex', step })
const behind = (page: string | null = null) => movesBehind(store(), page).map((move) => move.id)
const open = () => {
  const last = behind().at(-1)!
  store().lookBack({ nodeId: last, until: last, whole: false })
}
// Everything the run is made of: the look back itself is the only thing that may change.
const run = () => JSON.stringify({ ...store(), back: null })
const again = (id: string) => saidAgain(store(), LINE.find((move) => move.id === id)!, true)

describe('looking back in a line', () => {
  it('reaches what was played before the move on the page, and no further', () => {
    start('play')
    expect(behind()).toEqual([])
    store().playNextMove()
    expect(behind()).toEqual([])
    store().playNextMove()
    store().playNextMove()
    expect(behind()).toEqual(['e4', 'e5'])
    // A page that is not about the last move lets it be seen too.
    expect(behind('closing')).toEqual(['e4', 'e5', 'Bc4'])
    const look = { nodeId: 'e4', until: 'e5', whole: false }
    expect(around(LINE, look).before).toBeUndefined()
    expect(around(LINE, look).after?.id).toBe('e5')
    expect(around(LINE, { ...look, nodeId: 'e5' }).after).toBeUndefined()
  })

  it('never opens a move the student has not seen', () => {
    start('play')
    store().playNextMove()
    store().lookBack({ nodeId: 'Bc4', until: 'Bc4', whole: false })
    expect(store().back).toBeNull()
  })

  it('changes nothing of the run, takes no move, and comes back to the same point', () => {
    start('recall')
    store().handlePlayerMove('e2', 'e4')
    store().commitOpponentMove()
    // A miss, a hint asked for: all of it has to be there on the way back.
    store().handlePlayerMove('a2', 'a3')
    store().requestHint()
    const before = run()
    open()
    expect(store().back?.nodeId).toBe('e4')
    expect(store().handlePlayerMove('f1', 'c4')).toBe(false)
    store().lookBack({ nodeId: 'e4', until: 'e4', whole: true })
    expect(run()).toBe(before)
    store().lookBack(null)
    expect(run()).toBe(before)
    expect(store().handlePlayerMove('f1', 'c4')).toBe(true)
  })

  it('tells the move again as it was told', () => {
    start('play')
    for (let i = 0; i < 4; i++) store().playNextMove()
    expect(again('e4')).toMatchObject({ said: SAID.e4, held: null })
    expect(again('e5')).toMatchObject({ said: null, held: null })
  })

  it('keeps every explanation for the end while the line is asked from memory', () => {
    start('recall')
    store().handlePlayerMove('e2', 'e4')
    store().commitOpponentMove()
    expect(again('e4')).toEqual({ said: null, cut: false, drawings: [], held: 'memory' })
    store().handlePlayerMove('f1', 'c4')
    store().commitOpponentMove()
    store().handlePlayerMove('d2', 'd3')
    store().endLine()
    expect(again('Bc4')).toMatchObject({ said: SAID.Bc4, held: null })
  })

  it('holds an explanation that names the move being asked', () => {
    start('play')
    for (let i = 0; i < 4; i++) store().playNextMove()
    // Asked for d3 on the board, as a question of the lesson does.
    useGameStore.setState({ status: 'idle', card: { nodeId: 'd3' } as never })
    expect(again('Bc4')).toEqual({ said: null, cut: false, drawings: [], held: 'answer' })
    expect(again('e4').said).toBe(SAID.e4)
  })
})
