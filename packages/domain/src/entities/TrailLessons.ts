// The tutorial lessons the trail points at, by the key each one keeps for life ([LessonKey] in the
// PGN, `sourceKey` in the database). The number of a lesson changes when a course is put in another
// order; its key does not, so the trail still leads to the same lesson.

import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG } from './TutorialSequence'

export interface TrailLessonRef {
  course: string
  key: string
  // Its number when it was listed here: what finds it in a copy of the course imported without
  // keys (a development database), and only there.
  order: number
}

function lessonsOf<K extends string>(course: string, keys: Record<K, string>): Record<K, TrailLessonRef> {
  const entries = Object.entries<string>(keys).map(([name, key], i) => [name, { course, key, order: i + 1 }])
  return Object.fromEntries(entries) as Record<K, TrailLessonRef>
}

export const FIRST_STEPS = lessonsOf(FIRST_STEPS_SLUG, {
  pawn: 'cmuk6f6kf0002nz00c8mdxvpn',
  rook: 'cmuk6ffum000snz00zbgbkuft',
  bishop: 'cmuk6fk19001qnz00ehuw57ut',
  queen: 'cmuk6fozl002snz000pk702p5',
  knight: 'cmuk6fqql003enz00ndna4o6p',
  king: 'cmuk6fv8d004enz00zzxv7g6e',
  castling: 'cmuk6fy5j0058nz00737hb974',
  enPassant: 'cmuk6g1gq005mnz00bw23u1kh',
  promotion: 'cmuk6g2ut0060nz00ya63173q',
  checkmate: 'cmuk6g3t8006cnz00adw9th80',
})

export const FUNDAMENTALS = lessonsOf(FUNDAMENTALS_SLUG, {
  pieceValues: 'c0mxppm63y00000037b4ea3d',
  trades: 'c0mxppm63y00000837b4ea3d',
  answeringCheck: 'c0mxppm63y00000e37b4ea3d',
  backRankMate: 'c0mxppm63y00000t37b4ea3d',
  ladderMate: 'c0mxppm63y00001037b4ea3d',
  queenMate: 'c0mxppm63y00001h37b4ea3d',
  scholarsMate: 'c0mxppm63y00001o37b4ea3d',
  knightFork: 'c0mxppm63y00002637b4ea3d',
  queenFork: 'c0mxppm63y00002f37b4ea3d',
  pin: 'c0mxppm63y00002o37b4ea3d',
  skewer: 'c0mxppm63y00002z37b4ea3d',
  discoveredAttack: 'c0mxppm63y00003837b4ea3d',
  centre: 'c0mxppm63y00003h37b4ea3d',
  development: 'c0mxppm63y00003w37b4ea3d',
  earlyQueen: 'c0mxppm63y00004c37b4ea3d',
  foolsMate: 'c0mxppm63y00004r37b4ea3d',
  legalTrap: 'c0mxppm63y00005237b4ea3d',
  opposition: 'c0mxppm63y00005d37b4ea3d',
  squareRule: 'c0mxppm63y00005m37b4ea3d',
  studyingOpenings: 'c0mxppm63y00006337b4ea3d',
})

export interface TrailLessonFact {
  course: string
  key: string
  order: number
  id: string
  completed: boolean
}

// How the trail finds its lessons in this library. `undefined`: the lesson left the course, so it
// is not asked for. `null`: the whole course is missing, so the step waits for it.
export function trailLessonFinder(
  named: readonly TrailLessonRef[],
  lessons: readonly TrailLessonFact[],
): (ref: TrailLessonRef) => TrailLessonFact | null | undefined {
  const keys = new Set(named.map((ref) => ref.key))
  const present = new Set(lessons.map((l) => l.course))
  const keyed = new Set(lessons.filter((l) => keys.has(l.key)).map((l) => l.course))
  return (ref) => {
    if (!present.has(ref.course)) return null
    return lessons.find((l) => l.course === ref.course && (keyed.has(ref.course) ? l.key === ref.key : l.order === ref.order))
  }
}
