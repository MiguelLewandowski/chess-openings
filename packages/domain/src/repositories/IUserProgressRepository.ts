import type { SM2Result } from '../entities/UserProgress'

export interface IUserProgressRepository {
  // With the review date: a practice before it is not a review (see schedulePractice).
  findByUserAndExercise(userId: string, exerciseId: string): Promise<SM2Result | null>
  upsert(userId: string, exerciseId: string, data: SM2Result): Promise<void>
}
