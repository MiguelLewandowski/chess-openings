import type { Language } from '../entities/Language'
import type { MissedMove } from '../entities/PracticeDetail'

// A move the student got wrong in a practice, with where it belongs. The side to play is the one
// to move in `fen`.
export interface MissedMoveEntry extends MissedMove {
  exerciseId: string
  // Null for the line of the lesson.
  cardKind: 'CRITICAL' | 'TRAP' | null
  lessonId: string
  lessonTitle: string
  openingName: string
  openingSlug: string
  openingLanguage: Language
  // When the practice was finished (ISO 8601).
  at: string
}
