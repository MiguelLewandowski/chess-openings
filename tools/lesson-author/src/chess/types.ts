import type { LessonNextTags, LessonPart, MoveAlternatives } from '@chess-openings/domain'

export type Color = 'w' | 'b'

export const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// One move of a chapter, with the positions on both sides of it. `ply` counts from the
// chapter's first move (1-based) and is used only to order and label things.
export interface LineNode {
  id: string
  ply: number
  san: string
  uci: string
  color: Color
  moveNumber: number
  fenBefore: string
  fenAfter: string
  mainline: boolean
  authorComment: string
  authorArrows: string[]
  authorHighlights: string[]
  alternatives?: MoveAlternatives | null
  share?: number | null
  // Marked ? or ?? in the PGN: a bad move shown on purpose.
  markedMistake?: boolean
  children: LineNode[]
}

export interface Chapter {
  index: number
  title: string
  studyName?: string
  studentColor: Color
  initialFen: string
  // The author's words before the first move: in a practice, what the exercise asks.
  intro?: string
  roots: LineNode[]
  // One of the lessons every student may open from the start.
  quickStart?: boolean
  // The part of the course; absent, a line.
  part?: LessonPart
  // What the student takes from the lesson, in one sentence.
  promise?: string
  // What to do once the line is over (see LessonNext).
  next?: LessonNextTags
}
