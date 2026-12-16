import { describe, expect, it } from 'vitest'
import { RUSH_MAX_MISTAKES } from '@chess-openings/domain'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { INITIAL_RUSH, rushAnswer, watchRushAnswer, type RushState } from '@/lib/rush-run'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const LINE: ExerciseMove[] = [
  { id: 'm1', san: 'e4', fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', parentId: null, isOpponentResponse: false },
]
const store = () => useGameStore.getState()

// The run as the screen drives it: one watcher per puzzle on the board, the answers folded into
// the score.
function play(id: string, moves: [string, string][], state: RushState): RushState {
  let next = state
  store().setupExercise(START, LINE, { exerciseId: id })
  const stop = watchRushAnswer(id, (right) => (next = rushAnswer(next, right, 10)))
  for (const [from, to] of moves) store().handlePlayerMove(from, to)
  // The board keeps the finished puzzle for a moment: later renders must not count it again.
  useGameStore.setState({ hintLevel: 0 })
  useGameStore.setState({ status: 'completed' })
  stop()
  return next
}

describe('the quick mode score', () => {
  it('counts one solved puzzle once: score 1, next puzzle', () => {
    expect(play('run:p1', [['e2', 'e4']], INITIAL_RUSH)).toMatchObject({ score: 1, index: 1, strikes: 0 })
  })

  it('counts a wrong move as one strike, however many follow', () => {
    expect(play('run:p1', [['d2', 'd4'], ['c2', 'c4']], INITIAL_RUSH)).toMatchObject({ score: 0, index: 1, strikes: 1 })
  })

  it('ignores a store change of another puzzle', () => {
    let state = INITIAL_RUSH
    store().setupExercise(START, LINE, { exerciseId: 'run:old' })
    const stop = watchRushAnswer('run:p2', (right) => (state = rushAnswer(state, right, 10)))
    store().handlePlayerMove('e2', 'e4')
    stop()
    expect(state).toEqual(INITIAL_RUSH)
  })

  it('ends on the third strike and when the puzzles run out', () => {
    const struck = rushAnswer({ ...INITIAL_RUSH, strikes: RUSH_MAX_MISTAKES - 1 }, false, 10)
    expect(struck.over).toBe('strikes')
    expect(rushAnswer({ ...INITIAL_RUSH, index: 9 }, true, 10).over).toBe('out')
  })
})
