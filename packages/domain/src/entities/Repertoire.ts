import type { BookMove } from './GameBook'

// What the student answers, position by position: the lines of the courses they study and the moves
// they chose by themselves. "Ready" means the answer is chosen, not that it is remembered.

// A line lesson (see isPlayedOnce) the student can open, in a course they study with this side.
export interface RepertoireLesson {
  course: string
  // When the student started the course: that is when they chose its moves.
  startedAt: Date
  order: number
  lessonId: string
  moves: readonly BookMove[]
}

// A move chosen outside any course.
export interface OwnMove {
  id: string
  // The position it answers and the one it leads to (positionKey).
  key: string
  next: string
  san: string
  chosenAt: Date
}

export type ReadyMove = { san: string; next: string } & ({ from: 'course'; course: string; lessonId: string } | { from: 'own'; moveId: string })

// The answer to each position. Two answers to the same one: the last the student chose. The same
// move in a course and on its own belongs to the course, so it is never asked twice.
export function buildRepertoire(lessons: readonly RepertoireLesson[], own: readonly OwnMove[]): Map<string, ReadyMove> {
  const chosenAt = new Map<string, number>()
  const answers = new Map<string, ReadyMove>()
  // Within a course the first lesson speaks; the course started last comes last and replaces.
  const ordered = [...lessons].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime() || a.course.localeCompare(b.course) || b.order - a.order)
  for (const { course, lessonId, startedAt, moves } of ordered) {
    for (const { before, after, san, main } of moves) {
      if (!main) continue
      answers.set(before, { san, next: after, from: 'course', course, lessonId })
      chosenAt.set(before, startedAt.getTime())
    }
  }
  for (const move of own) {
    const taught = answers.get(move.key)
    if (taught && (taught.san === move.san || (chosenAt.get(move.key) ?? 0) > move.chosenAt.getTime())) continue
    answers.set(move.key, { san: move.san, next: move.next, from: 'own', moveId: move.id })
  }
  return answers
}

// Whether a move chosen by the student still is their answer, and so is still asked in practice.
// `way`: what the student plays to get there. When one of those moves is no longer their answer, the
// position no longer comes up, and practice would ask for a move they gave up.
export function isStillOwn(move: Pick<OwnMove, 'id' | 'key'>, way: readonly { key: string; san: string }[], repertoire: ReadonlyMap<string, ReadyMove>): boolean {
  const answer = repertoire.get(move.key)
  if (answer?.from !== 'own' || answer.moveId !== move.id) return false
  return way.every(({ key, san }) => (repertoire.get(key)?.san ?? san) === san)
}
