import { mainLine, positionKey, type IngestExerciseData, type IngestLessonData, type IngestMoveNode } from '@chess-openings/domain'
import type { StoredExercise, StoredLesson } from './content-in-place'

// Finds, for each lesson and exercise of a revised course, the one the students already know.
// What is out of the course is a candidate too: that is how going back to an earlier version
// brings it back.

export interface ExercisePair {
  data: IngestExerciseData
  lesson: number // index of the revised lesson it is in
  stored: StoredExercise | null
}

export interface Pairing {
  lessons: (StoredLesson | null)[] // by index of the revised lesson; null is a new one
  exercises: ExercisePair[]
}

type Rule<S, N> = (stored: S, next: N) => boolean

export function pairContent(stored: StoredLesson[], next: IngestLessonData[]): Pairing {
  // The key is the identity; a PGN written without keys is matched by the title and then, for a
  // lesson that was renamed, by its moves.
  const lessons = pair(liveFirst(stored), next, [
    (s, n) => s.sourceKey === n.sourceKey,
    (s, n) => s.title === n.title,
    (s, n) => storedLine(s) === revisedLine(n),
  ])

  const wanted = next.flatMap((lesson, i) => lesson.exercises.map((data) => ({ data, lesson: i })))
  const known = stored.flatMap((lesson) => lesson.exercises.map((exercise) => ({ exercise, lessonId: lesson.id, retiredAt: exercise.retiredAt })))
  const inPlace: Rule<(typeof known)[number], (typeof wanted)[number]> = (s, n) => s.lessonId === lessons[n.lesson]?.id
  // A card is the position it asks, wherever it is; the demonstration and the practice are the
  // lesson's own.
  const sameCard: typeof inPlace = ({ exercise }, { data }) =>
    exercise.cardKind !== null && data.cardKind !== null && positionKey(exercise.initialFen ?? '') === positionKey(data.initialFen)
  const exercises = pair(liveFirst(known), wanted, [
    (s, n) => inPlace(s, n) && s.exercise.cardKind === null && n.data.cardKind === null && s.exercise.type === n.data.type,
    (s, n) => inPlace(s, n) && sameCard(s, n) && s.exercise.cardKind === n.data.cardKind,
    (s, n) => inPlace(s, n) && sameCard(s, n),
    sameCard,
    // The position of a card was corrected.
    (s, n) => inPlace(s, n) && s.exercise.cardKind !== null && s.exercise.cardKind === n.data.cardKind && s.exercise.title === n.data.title,
  ])
  return { lessons, exercises: wanted.map((w, i) => ({ ...w, stored: exercises[i]?.exercise ?? null })) }
}

// The first rule that finds a partner decides, and it is tried for everyone before the next one:
// a weaker match never takes what a stronger one would claim.
function pair<S, N>(stored: S[], next: N[], rules: Rule<S, N>[]): (S | null)[] {
  const left = [...stored]
  const pairs: (S | null)[] = next.map(() => null)
  for (const rule of rules) {
    next.forEach((n, i) => {
      if (pairs[i]) return
      const at = left.findIndex((s) => rule(s, n))
      if (at >= 0) [pairs[i]] = left.splice(at, 1)
    })
  }
  return pairs
}

const liveFirst = <T extends { retiredAt: Date | null }>(items: T[]): T[] => [...items.filter((i) => !i.retiredAt), ...items.filter((i) => i.retiredAt)]

function storedLine(lesson: StoredLesson): string {
  const theory = lesson.exercises.find((e) => e.type === 'THEORY')
  return theory ? lineKey(theory.initialFen, mainLine(theory.moves).map((m) => m.san)) : ''
}

function revisedLine({ initialFen, exercises }: IngestLessonData): string {
  const sans: string[] = []
  let node: IngestMoveNode | undefined = exercises.find((e) => e.type === 'THEORY')?.moves[0]
  for (; node; node = node.children[0]) sans.push(node.san)
  return lineKey(initialFen, sans)
}

const lineKey = (fen: string | null, sans: string[]): string => `${positionKey(fen ?? '')} ${sans.join(' ')}`
