import { walkPath } from '@chess-openings/domain'
import type { ExerciseMove, GameStatus } from '@/store/GameStore'
import { coachComment } from './coach-message'
import { mainLine } from './lesson-reader'

// The parts of a lesson, in the order the student meets them:
//   open    the position the line ends in and what the lesson promises
//   known   the start the student already practised in another lesson, which plays by itself
//   play    the line along the arrow, one half-move and one sentence at a time
//   offer   another reply the other side has, that the student may want to see
//   branch  that reply, along the arrow like the line
//   recall  the same line from memory. Puzzles, cards and the student's own mistakes are only this
//   train   after the end, one by one, the moves that got away
//   close   the end of a lesson played once, which comes right after the line
export type LessonStep = 'open' | 'known' | 'play' | 'offer' | 'branch' | 'recall' | 'train' | 'close'

// Whether the arrow shows the student each move.
export const isGuided = (step: LessonStep) => step === 'play' || step === 'branch'

// Where a run stands. `startNodeId`: the last move of the known start, null when the line is
// played from its first move.
export interface LessonPlaceInLine {
  step: LessonStep
  currentNodeId: string | null
  status: GameStatus
}
interface LessonLineRun {
  exerciseMoves: ExerciseMove[]
  startNodeId: string | null
  // An author's card: after each of its moves, too, there is something to read.
  card?: boolean
}

export const firstChild = (moves: ExerciseMove[], parentId: string | null) => moves.find((m) => m.parentId === parentId)

export const findNode = (moves: ExerciseMove[], id: string | null) => moves.find((m) => m.id === id)

// The moves that lead to a position, both sides, as they are written.
export function pathTo(moves: ExerciseMove[], id: string | null): string[] {
  const path: string[] = []
  for (let node = findNode(moves, id); node; node = findNode(moves, node.parentId)) path.unshift(node.san)
  return path
}

// The lesson's tree with these moves as its line: wherever a move has more than one answer the first is
// the one followed (see firstChild), and theirs come first.
export function alongPath(moves: ExerciseMove[], sans: readonly string[]): ExerciseMove[] {
  const path = walkPath(moves, sans)
  return [...path, ...moves.filter((move) => !path.includes(move))]
}

// Where a path leaves the lesson's line: the reply that makes it another one.
export function deviationOf(moves: ExerciseMove[], sans: readonly string[]): ExerciseMove | undefined {
  const line = mainLine(moves)
  return walkPath(moves, sans).find((move) => !line.includes(move))
}

// What else the other side plays where it played this move, the most common first, with the way each
// one goes on. Only those the lesson answers.
export function otherReplies(moves: ExerciseMove[], reply: ExerciseMove): { move: ExerciseMove; path: string[] }[] {
  return moves
    .filter((move) => move !== reply && move.parentId === reply.parentId && move.isOpponentResponse && firstChild(moves, move.id))
    .sort((a, b) => (b.share ?? 0) - (a.share ?? 0))
    .map((move) => {
      let last = move
      for (let next = firstChild(moves, last.id); next; next = firstChild(moves, last.id)) last = next
      return { move, path: pathTo(moves, last.id) }
    })
}

// The run standing at a move, with the control back to whoever goes next. The other side answers by
// itself; along the arrow, only once the student read what was said of the move on the board.
export function arriveAt({ exerciseMoves, startNodeId, card }: LessonLineRun, step: LessonStep, nodeId: string | null): LessonPlaceInLine {
  if (step === 'open') return { step, currentNodeId: null, status: 'waiting' }
  if (step === 'known') {
    return nodeId === startNodeId ? arriveAt({ exerciseMoves, startNodeId }, 'play', nodeId) : { step, currentNodeId: nodeId, status: 'thinking' }
  }
  const next = firstChild(exerciseMoves, nodeId)
  const at = { step, currentNodeId: nodeId }
  if (step === 'offer' || step === 'close') return { ...at, status: 'completed' }
  if (step === 'train') return { ...at, status: next && !next.isOpponentResponse ? 'idle' : 'waiting' }
  if (!next) return { ...at, status: 'completed' }
  if (!next.isOpponentResponse) return { ...at, status: 'idle' }
  // Nothing is said of the last known move: the page starts at the one after it.
  const said = (isGuided(step) || card) && nodeId !== startNodeId ? findNode(exerciseMoves, nodeId) : undefined
  return { ...at, status: said && coachComment(said) ? 'waiting' : 'thinking' }
}

// Whether the board waits for an answer in the middle of the line instead of showing the arrow. What is
// asked is known by the position it leads to, which the practice shares with the theory.
export function isAsking(run: { step: LessonStep; status: GameStatus; exerciseMoves: ExerciseMove[]; currentNodeId: string | null; questions: Readonly<Record<string, string | null>>; answered: readonly string[] }): boolean {
  if (run.status !== 'idle' && run.status !== 'error') return false
  if (run.step === 'train') return true
  const next = run.step === 'play' ? firstChild(run.exerciseMoves, run.currentNodeId) : undefined
  return !!next && !next.isOpponentResponse && next.fen in run.questions && !run.answered.includes(next.fen)
}

// The last move of a known start of this many half-moves.
export function startOf(line: ExerciseMove[], knownMoves: number): string | null {
  return line[knownMoves - 1]?.id ?? null
}

interface Line {
  initialFen: string
  moves: ExerciseMove[]
}

// The side to move plays the first move: that is the student unless the first move is flagged as the
// opponent's. Reading it from the FEN covers exercises that start mid-game with Black to move.
export function studentSide(initialFen: string, moves: ExerciseMove[]): 'white' | 'black' {
  return (initialFen.split(' ')[1] === 'b') === !firstChild(moves, null)?.isOpponentResponse ? 'black' : 'white'
}

// Whether the practice starts somewhere else than the line that was shown: its moves were never seen,
// so nothing is asked from memory. The student applies the idea, from the author's instruction.
export function isApplied(watch: Line | null, practice: Line): boolean {
  return watch !== null && watch.initialFen !== practice.initialFen
}

// How much of the known start the practice shares: a card (no line to compare) and an ending are practised
// from another position, and a review may leave the line before the known start is over.
export function knownInPractice(watch: Line | null, practice: Line, knownMoves: number): number {
  if (!watch || isApplied(watch, practice)) return 0
  const line = mainLine(watch.moves)
  const apart = mainLine(practice.moves).findIndex((move, index) => move.san !== line[index]?.san)
  return apart < 0 ? knownMoves : Math.min(knownMoves, apart)
}

// Where "back" leads along the arrow, or null at its first stop. Where the reply comes by itself
// there is nothing to read, so it is not a stop.
export function previousStop(run: LessonLineRun, nodeId: string | null): { nodeId: string | null } | null {
  let at = nodeId === run.startNodeId ? undefined : findNode(run.exerciseMoves, nodeId)
  while (at) {
    if (arriveAt(run, 'play', at.parentId).status !== 'thinking') return { nodeId: at.parentId }
    at = at.parentId === run.startNodeId ? undefined : findNode(run.exerciseMoves, at.parentId)
  }
  return null
}

// How long the known start waits on each move: slow enough to follow, never a long wait.
const KNOWN_MOVE_MS = 350
const KNOWN_MOVE_MIN_MS = 200
const KNOWN_START_MAX_MS = 2600

export function knownMoveMs(knownMoves: number): number {
  return Math.max(KNOWN_MOVE_MIN_MS, Math.min(KNOWN_MOVE_MS, KNOWN_START_MAX_MS / Math.max(1, knownMoves)))
}
