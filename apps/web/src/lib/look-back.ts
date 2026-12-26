import type { ExerciseMove, GameState } from '@/store/GameStore'
import type { Drawing } from './board/drawing'
import { citedShapes } from './board-shapes'
import { coachComment } from './coach-message'
import { coachVoice } from './coach-voice'
import { findNode, firstChild, isAsking } from './lesson-steps'

// The student looking at a move already played, while the lesson waits where it was.
export interface LookBack {
  nodeId: string
  // The last move there is to look at: the one after it is where the lesson stands.
  until: string
  // The whole comment, not only what the lesson says out loud.
  whole: boolean
}

// Pages that are not about the move on the board: from them it is one of the moves to look at.
const PAST_THE_MOVE = ['plan', 'offer', 'closing']

function playedTo(moves: ExerciseMove[], id: string | null): ExerciseMove[] {
  const path: ExerciseMove[] = []
  for (let node = findNode(moves, id); node; node = findNode(moves, node.parentId)) path.unshift(node)
  return path
}

// The moves there are to look at from a page of the lesson (see LessonSheet's `page`), never one the
// student has not seen on the board.
export function movesBehind(s: Pick<GameState, 'step' | 'exerciseMoves' | 'currentNodeId' | 'rewind'>, page: string | null): ExerciseMove[] {
  if (s.step === 'open' || s.step === 'known' || s.rewind) return []
  const path = playedTo(s.exerciseMoves, s.currentNodeId)
  return page !== null && PAST_THE_MOVE.includes(page) ? path : path.slice(0, -1)
}

// The moves on each side of the one being looked at.
export function around(moves: ExerciseMove[], { nodeId, until }: LookBack): { before?: ExerciseMove; after?: ExerciseMove } {
  const path = playedTo(moves, until)
  const at = path.findIndex((move) => move.id === nodeId)
  return { before: path[at - 1], after: path[at + 1] }
}

export interface SaidAgain {
  said: string | null
  // There is more of it than what is said.
  cut: boolean
  drawings: Drawing[]
  // Why the explanation waits: the line is being asked from memory, or it names the move asked now.
  held: 'memory' | 'answer' | null
}

const CASTLING = /\bO-O|\broque|\broca|\bcastl|\benroc|\benroque/i
const squareOf = (san: string) => san.match(/[a-h][1-8](?=[^a-h1-8]*$)/)?.[0]

function names(text: string, san: string): boolean {
  const square = squareOf(san)
  return square ? text.includes(square) : CASTLING.test(text)
}

// What was said of a move, told again. While the line is asked from memory nothing is: the words about
// a move often name the next ones. In front of a question, words that name its
// answer wait too: with only that sentence taken out, the rest stops making sense.
export function saidAgain(s: Pick<GameState, 'step' | 'status' | 'exerciseMoves' | 'currentNodeId' | 'questions' | 'answered' | 'card' | 'todo'>, move: ExerciseMove, whole = false): SaidAgain {
  const nothing = { said: null, cut: false, drawings: [] }
  const full = coachComment(move)
  if (s.step === 'recall' && !s.card && s.todo === null) return { ...nothing, held: 'memory' }
  if (!full) return { ...nothing, held: null }
  const asking = isAsking(s) || (s.card && (s.status === 'idle' || s.status === 'error'))
  const answer = asking ? firstChild(s.exerciseMoves, s.currentNodeId)?.san : undefined
  if (answer && names(full, answer)) return { ...nothing, held: 'answer' }
  const voice = coachVoice(full)
  const said = whole ? full : voice.said
  const square = answer && squareOf(answer)
  return { said, cut: voice.cut, drawings: citedShapes(move.visualMarkers, said).filter(({ from, to }) => !square || (to ?? from) !== square), held: null }
}
