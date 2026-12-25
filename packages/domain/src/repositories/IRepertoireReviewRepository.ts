import type { PieceColor } from '../services/IGameHistorySource'

// The review of an answer of the student's: of the move they chose, or of the lesson that teaches it.
export interface AnswerReview {
  card: { kind: 'own'; moveId: string } | { kind: 'lesson'; exerciseId: string }
  san: string
  nextReview: Date
  // When the student last chose or practised it.
  seenAt: Date
}

export interface IRepertoireReviewRepository {
  // One entry per position asked, in the same order: null where the student has no answer, or has it
  // only in a lesson they have not practised yet.
  findReviews(userId: string, positions: readonly { color: PieceColor; key: string }[]): Promise<(AnswerReview | null)[]>
  bringForward(userId: string, card: AnswerReview['card'], nextReview: Date, now: Date): Promise<void>
}
