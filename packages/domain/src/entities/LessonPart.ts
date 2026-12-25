import { ChallengeError } from './Challenge'

// The parts of an opening course, in the order the page lists them: what an opening is and what this
// one wants, the lines to remember, then what comes after them. A course that does not say has only
// lines.
export const LESSON_PARTS = ['START', 'LINES', 'MIDDLEGAME', 'ENDGAMES', 'GAMES'] as const
export type LessonPart = (typeof LESSON_PARTS)[number]

export const DEFAULT_LESSON_PART: LessonPart = 'LINES'

// Repetition is for moves that repeat in a game; an idea is understood and used. Only a line of an
// opening is asked from memory, comes back for review, has a pawn and a column in the notebook, and
// counts as the student's book in their games. Every other lesson is played once.
export function isPlayedOnce({ isTutorial, part = DEFAULT_LESSON_PART }: { isTutorial: boolean; part?: LessonPart }): boolean {
  return isTutorial || part !== 'LINES'
}

// [Part "middlegame"], on the first chapter of the lesson. Undefined when the file does not say.
export function readLessonPart(raw: string | undefined): LessonPart | undefined {
  if (!raw?.trim()) return undefined
  const part = LESSON_PARTS.find((known) => known === raw.trim().toUpperCase())
  if (!part) throw new ChallengeError(`[Part "${raw}"] não existe. Use: ${LESSON_PARTS.map(writeLessonPart).join(', ')}`)
  return part
}

export const writeLessonPart = (part: LessonPart): string => part.toLowerCase()
