import type { BookLesson } from '../entities/GameBook'

export interface IGameBookRepository {
  // The lessons, done or not, of the opening courses the student studies with this side.
  findLessons(userId: string, side: 'white' | 'black'): Promise<BookLesson[]>
  // When the exercise comes back for review; null without progress.
  findNextReview(userId: string, exerciseId: string): Promise<Date | null>
  // Lines a game already brought back and the student has not practised since.
  countBroughtBack(userId: string): Promise<number>
}
