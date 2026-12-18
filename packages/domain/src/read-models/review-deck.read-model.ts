import type { Language } from '../entities/Language'

// The student's deck of spaced-repetition cards: every line and lesson card already practised
// that comes back for review, grouped by course. A LINE is a lesson's main line; CRITICAL and
// TRAP are the short cards attached to a lesson.
export type ReviewCardKind = 'LINE' | 'CRITICAL' | 'TRAP'

export interface ReviewKindCount {
  total: number
  due: number
}

export interface ReviewDeckCourse {
  slug: string
  name: string
  language: Language
  total: number
  // Due now (the SM-2 date has passed).
  due: number
  // The next card of this course that is not due yet, ISO; null when none.
  nextReview: string | null
  kinds: Record<ReviewCardKind, ReviewKindCount>
}

export interface ReviewDeck {
  total: number
  due: number
  nextReview: string | null
  // Most cards due first, then the biggest, then by name.
  courses: ReviewDeckCourse[]
}
