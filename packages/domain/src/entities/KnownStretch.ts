import { STARTING_FEN, type LessonLine } from './LessonBranch'

export interface KnownStretchInput {
  line: LessonLine
  // The first lesson of the course is where the shared moves are taught: it is always played whole.
  firstOfCourse: boolean
  // The lines of the course's other lessons that the student has practised.
  practiced: LessonLine[]
}

// How many moves from the start of the line, both sides counted, the student has already played in
// another lesson of the course: the longest start it shares with one of them.
export function knownStretch({ line, firstOfCourse, practiced }: KnownStretchInput): number {
  if (firstOfCourse) return 0
  return Math.max(0, ...practiced.map((other) => sharedStart(line, other)))
}

function sharedStart(a: LessonLine, b: LessonLine): number {
  if ((a.initialFen ?? STARTING_FEN) !== (b.initialFen ?? STARTING_FEN)) return 0
  const parting = a.sans.findIndex((san, ply) => san !== b.sans[ply])
  return parting === -1 ? a.sans.length : parting
}
