import type { Language } from '../entities/Language'
import type { PawnCount, PawnState } from '../entities/LessonPawn'

// One file of the notebook's board: the pawn of a lesson (see LessonPawn).
export interface LessonPawn extends PawnState {
  lessonId: string
  title: string
  order: number
  // ISO; null at home.
  nextReview: string | null
}

// A course as the board of its pawns, one per lesson, in lesson order. A tutorial has none: its
// lessons never come back.
export interface Notebook {
  openingId: string
  // Its own address: for a path of a family, the path's, like ContinueLesson.openingSlug.
  slug: string
  name: string
  language: Language
  // The side the student plays: the colour of the pawns.
  side: 'white' | 'black'
  pawns: LessonPawn[]
  count: PawnCount
}
