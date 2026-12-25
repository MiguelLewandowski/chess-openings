import type { Language } from '../entities/Language'
import type { PawnCount, PawnRank, PawnState } from '../entities/LessonPawn'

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

// A pawn that moved today: from where it stood when the day began to where it is now.
export interface PawnWalkedToday {
  lessonId: string
  title: string
  order: number
  // The course, as on its notebook.
  slug: string
  name: string
  language: Language
  side: 'white' | 'black'
  from: PawnRank
  to: PawnRank
}

// The day of study, for "done for today": what it moved and what the next one brings back.
export interface StudyDayReport {
  walks: PawnWalkedToday[]
  // Lines, cards and moves of the repertoire that come back tomorrow, on top of what is still due now.
  backTomorrow: number
  // The moves the student chose outside any course: how many are due now, and when the next one after
  // them is (ISO).
  ownMoves: { due: number; next: string | null }
}
