import type { SparringEnding } from '../entities/SparringGame'

export interface StoredSparringGame {
  startFen: string
  ending: SparringEnding
  studentMoves: number
  reviewed: boolean
  xpEarned: number
  reviewXp: number
}

export interface ISparringGameRepository {
  // The game the browser already sent under this id (a resend after a lost answer).
  findGame(userId: string, gameId: string): Promise<StoredSparringGame | null>
  // The position is on a line of some lesson the student can open.
  isLessonPosition(userId: string, fen: string): Promise<boolean>
  // When the games (and, apart, the reviews) that earned XP were paid, from `since` on.
  paidGameTimes(userId: string, since: Date): Promise<Date[]>
  paidReviewTimes(userId: string, since: Date): Promise<Date[]>
}
