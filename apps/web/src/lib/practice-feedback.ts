import type { GameStatus, HintLevel, SessionMode } from '@/store/GameStore'

// What the practice screen tells the student about their last move. The store only knows the
// session's state; whether the move just played was the student's (and so was right, since
// only the line's move advances) is read from the tree.
export type PracticeFeedback = 'opponent' | 'turn' | 'correct' | 'wrong' | 'done'

interface FeedbackInput {
  status: GameStatus
  mode: SessionMode
  // A guided demonstration takes moves from the board: it answers them like a practice.
  guided?: boolean
  hintLevel: HintLevel
  currentNodeId: string | null
  moves: { id: string; parentId: string | null; isOpponentResponse: boolean }[]
}

export function practiceFeedback({ status, mode, guided = false, hintLevel, currentNodeId, moves }: FeedbackInput): PracticeFeedback | null {
  if (mode !== 'practice' && !guided) return null
  if (status === 'completed') return 'done'
  if (status === 'error') return 'wrong'

  const current = moves.find((m) => m.id === currentNodeId)
  if (status === 'thinking') return current && !current.isOpponentResponse ? 'correct' : 'opponent'

  if (hintLevel > 0) return 'turn'
  // Back on the student's turn: praise only if the move before the opponent's reply was theirs.
  const previous = current ? moves.find((m) => m.id === current.parentId) : undefined
  return previous && !previous.isOpponentResponse ? 'correct' : 'turn'
}
