import type { Language } from '../entities/Language'
import type { PuzzleStrength } from '../entities/StudentMarks'

// The position a mark happened on, from the student's side, with the move that reached it.
export interface MarkPosition {
  fen: string
  side: 'white' | 'black'
  move: { from: string; to: string } | null
}

// The first line that became a queen; the position is the end of that line.
export interface QueenMark {
  // ISO; null when the pawn was a queen before the days were kept.
  at: string | null
  lessonId: string
  lessonTitle: string
  // The course, as on its notebook.
  name: string
  language: Language
  position: MarkPosition
}

// The first mistake from the student's own games that they answered right, alone.
export interface MistakeMark {
  at: string
  // SAN in English letters.
  played: string
  best: string
  position: MarkPosition
}

export interface MateMark {
  at: string
  // OpponentLevel key; null in a game that did not say.
  level: string | null
  position: MarkPosition
}

// What the profile shows besides the notebooks and the days: see StudentMarks.
export interface StudentRecord {
  strength: PuzzleStrength
  marks: { queen: QueenMark | null; mistake: MistakeMark | null; mate: MateMark | null }
}
