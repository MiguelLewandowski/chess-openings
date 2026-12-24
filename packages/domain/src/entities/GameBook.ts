import type { AlsoGoodMove } from './MoveAlternatives'
import { isStartingPosition, positionKey } from './SparringGame'

// A finished game against the courses the student studies: the move at which the student, not the
// opponent, left the book. Positions are compared, not move orders, so a line reached by another
// order is still the line.

// A move of the game, as the replay of the rules of chess saw it.
export interface GamePly {
  // The positions before and after it (positionKey).
  before: string
  after: string
  san: string
  byStudent: boolean
  // The number written beside it in a scoresheet.
  number: number
}

// A move the course asks of the student.
export interface BookMove {
  before: string
  after: string
  san: string
  also: readonly AlsoGoodMove[]
  // False for a sideline of the exercise: accepted, but not what "the book plays".
  main: boolean
}

export interface BookLesson {
  exerciseId: string
  order: number
  // Done by the student, in a course they can open: only then can its line come back.
  studied: boolean
  // The student can open it now.
  open: boolean
  moves: readonly BookMove[]
}

export interface BookDeparture {
  // 'left': the lesson was studied and the move is not good enough. 'also': the move is as good as
  // the book's. 'unstudied': the book has an answer in a lesson the student has not done yet.
  kind: 'left' | 'also' | 'unstudied'
  // Index in the game's moves.
  ply: number
  number: number
  played: string
  book: string
  lesson: BookLesson
}

// Null when there is nothing to tell: the opponent left first, the line ended, or the student
// opened with something else altogether. That last one is a choice of opening, not a slip: in a game
// from the first move the student must have played a move of the book before it counts, while one
// that starts further on ("Play this opening") is in the book from there.
export function bookDeparture(plies: readonly GamePly[], lessons: readonly BookLesson[]): BookDeparture | null {
  const ordered = [...lessons].sort((a, b) => Number(b.studied) - Number(a.studied) || Number(b.open) - Number(a.open) || a.order - b.order)
  const answers = new Map<string, { move: BookMove; lesson: BookLesson }[]>()
  const reached = new Set<string>()
  for (const lesson of ordered) {
    for (const move of lesson.moves) {
      reached.add(move.after)
      const here = answers.get(move.before) ?? []
      here.push({ move, lesson })
      answers.set(move.before, here)
    }
  }

  let onBook = plies.length > 0 && !isStartingPosition(plies[0].before)
  for (let ply = 0; ply < plies.length; ply++) {
    const { before, after, san, byStudent, number } = plies[ply]
    const here = byStudent ? answers.get(before) : undefined
    if (!here) continue
    if (reached.has(after)) {
      onBook = true
      continue
    }
    if (!onBook) return null
    const { move, lesson } = here.find((a) => a.move.main) ?? here[0]
    const found = { ply, number, played: san, book: move.san, lesson }
    if (here.some((a) => a.move.also.some((m) => m.san === san))) return { kind: 'also', ...found }
    if (lesson.studied) return { kind: 'left', ...found }
    return lesson.open ? { kind: 'unstudied', ...found } : null
  }
  return null
}

export interface BookTreeMove {
  id: string
  parentId: string | null
  san: string
  // The position after the move.
  fen: string
  isOpponentResponse: boolean
  also: readonly AlsoGoodMove[]
}

// The student's moves of an exercise, each with the position it answers. The first child is the
// book's move, as in the practice (see judgePracticeMove).
export function bookMovesOf(initialFen: string, moves: readonly BookTreeMove[]): BookMove[] {
  const byId = new Map(moves.map((m) => [m.id, m]))
  const firstChild = new Map<string | null, string>()
  for (const move of moves) if (!firstChild.has(move.parentId)) firstChild.set(move.parentId, move.id)
  return moves
    .filter((m) => !m.isOpponentResponse)
    .map((m) => ({
      before: positionKey(m.parentId === null ? initialFen : (byId.get(m.parentId)?.fen ?? initialFen)),
      after: positionKey(m.fen),
      san: m.san,
      also: m.also,
      main: firstChild.get(m.parentId) === m.id,
    }))
}
