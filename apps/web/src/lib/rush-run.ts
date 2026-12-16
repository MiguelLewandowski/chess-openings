import { RUSH_MAX_MISTAKES } from '@chess-openings/domain'
import { useGameStore } from '@/store/GameStore'

// The quick mode's score, folded from the answers. `over` says why the run stopped.
export interface RushState {
  index: number
  score: number
  strikes: number
  over: 'strikes' | 'out' | null
}

export const INITIAL_RUSH: RushState = { index: 0, score: 0, strikes: 0, over: null }

export function rushAnswer(state: RushState, right: boolean, total: number): RushState {
  const score = right ? state.score + 1 : state.score
  const strikes = right ? state.strikes : state.strikes + 1
  const index = state.index + 1
  const over = strikes >= RUSH_MAX_MISTAKES ? 'strikes' : index >= total ? 'out' : null
  return { index, score, strikes, over }
}

// Calls `onAnswer` once for the puzzle on the board: false at its first wrong move (a strike, as
// in Puzzle Rush), true when its line is done. It reads the store's own changes and only those of
// this puzzle: a render that still sees the previous puzzle "completed" cannot count it twice.
export function watchRushAnswer(exerciseId: string, onAnswer: (right: boolean) => void): () => void {
  let answered = false
  return useGameStore.subscribe((next, prev) => {
    if (answered || next.exerciseId !== exerciseId || prev.exerciseId !== exerciseId) return
    if (next.mistakes > prev.mistakes) {
      answered = true
      onAnswer(false)
    } else if (next.status === 'completed' && prev.status !== 'completed') {
      answered = true
      onAnswer(true)
    }
  })
}
