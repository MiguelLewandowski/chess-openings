import type { GameStatus, HintLevel, SessionMode } from '@/store/GameStore'
import type { CoachLine } from './coach-message'

// What the practice screen tells the student about their last move. The store only knows the
// session's state; whether the move just played was the student's (and so was right, since
// only the line's move advances) is read from the tree.
export type PracticeFeedback = 'opponent' | 'turn' | 'correct' | 'wrong' | 'done'

interface FeedbackInput {
  status: GameStatus
  mode: SessionMode
  // A guided demonstration takes moves from the board: it answers them like a practice.
  guided?: boolean
  // A guided demonstration whose replies wait for "next" (SetupOptions.pausedReplies): only a
  // move off the line gets a verdict; the line itself is read move by move, as in a plain one.
  pausedReplies?: boolean
  hintLevel: HintLevel
  currentNodeId: string | null
  moves: { id: string; parentId: string | null; isOpponentResponse: boolean }[]
}

export function practiceFeedback({ status, mode, guided = false, pausedReplies = false, hintLevel, currentNodeId, moves }: FeedbackInput): PracticeFeedback | null {
  if (mode !== 'practice' && !guided) return null
  if (mode !== 'practice' && pausedReplies) return status === 'error' ? 'wrong' : null
  if (status === 'completed') return 'done'
  if (status === 'error') return 'wrong'

  const current = moves.find((m) => m.id === currentNodeId)
  if (status === 'thinking') return current && !current.isOpponentResponse ? 'correct' : 'opponent'

  if (hintLevel > 0) return 'turn'
  // Back on the student's turn: praise only if the move before the opponent's reply was theirs.
  const previous = current ? moves.find((m) => m.id === current.parentId) : undefined
  return previous && !previous.isOpponentResponse ? 'correct' : 'turn'
}

// The student's move the verdict on screen is about: the one on the board, or the one the other
// side has just answered.
export function lastStudentMove(moves: FeedbackInput['moves'], currentNodeId: string | null): string | null {
  const current = moves.find((m) => m.id === currentNodeId)
  if (!current) return null
  return current.isOpponentResponse ? current.parentId : current.id
}

// What the coach says, in reading order: the words on the student's last move first, then the
// current line (the opponent's reply and the next instruction). Said once while the current line
// is one of them, and the generic end line gives way to the practice's own closing words.
export function coachWords({ comment, moveComments }: { comment: CoachLine; moveComments: CoachLine[] }): CoachLine[] {
  if (moveComments.length === 0) return [comment]
  const genericEnd = comment.kind === 'copy' && comment.key === 'lessonCompleted'
  if (genericEnd || moveComments.some((line) => sameLine(comment, line))) return moveComments
  return [...moveComments, comment]
}

function sameLine(a: CoachLine, b: CoachLine): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

// The run's combo, shown only at the moment it grows: beside the verdict on a right move, from
// the second in a row. While the student thinks, after a mistake or at the end it is not shown.
export function comboOnScreen(feedback: PracticeFeedback | null, combo: number): number | null {
  return feedback === 'correct' && combo >= 2 ? combo : null
}
