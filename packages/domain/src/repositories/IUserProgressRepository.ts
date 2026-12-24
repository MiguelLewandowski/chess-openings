import type { PawnRank } from '../entities/LessonPawn'
import type { PractisedState, SM2Result } from '../entities/UserProgress'

// The rank means something only for the line of a lesson (see LessonPawn).
export type StoredProgress = PractisedState & { rank: PawnRank }

export interface IUserProgressRepository {
  // With the review date: a practice before it is not a review (see schedulePractice).
  findByUserAndExercise(userId: string, exerciseId: string): Promise<StoredProgress | null>
  upsert(userId: string, exerciseId: string, data: SM2Result): Promise<void>
}
