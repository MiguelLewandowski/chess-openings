import { STARTING_FEN, type LessonLine } from './LessonBranch'

// Fewer moves than this left to the student and there is no lesson: up to two, the grade even reads
// the line as a short exercise (see SHORT_EXERCISE_MAX_MOVES).
export const STUDENT_MOVES_LEFT_MIN = 3

export interface KnownStretchInput {
  line: LessonLine
  // The opponent makes the first move of the line.
  opponentStarts: boolean
  // The first lesson of the course is where the shared moves are taught: it is always played whole.
  firstOfCourse: boolean
  // The lines of the course's other lessons that the student has practised.
  practiced: LessonLine[]
}

// How many moves from the start of the line, both sides counted, the student has already played in
// another lesson of the course: the longest start it shares with one of them. It stops earlier when
// needed to leave the student some moves to play.
export function knownStretch({ line, opponentStarts, firstOfCourse, practiced }: KnownStretchInput): number {
  if (firstOfCourse) return 0
  const studentPlies = line.sans.map((_, ply) => ply).filter((ply) => (ply % 2 === 0) !== opponentStarts)
  const lastStart = studentPlies[studentPlies.length - STUDENT_MOVES_LEFT_MIN] ?? 0
  return Math.min(lastStart, Math.max(0, ...practiced.map((other) => sharedStart(line, other))))
}

function sharedStart(a: LessonLine, b: LessonLine): number {
  if ((a.initialFen ?? STARTING_FEN) !== (b.initialFen ?? STARTING_FEN)) return 0
  const parting = a.sans.findIndex((san, ply) => san !== b.sans[ply])
  return parting === -1 ? a.sans.length : parting
}
