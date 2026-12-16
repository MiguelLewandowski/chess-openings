import type { PuzzlePlayer } from '../entities/PuzzleRating'
import type { PuzzleXpEntry, RushRunState } from '../entities/PuzzleLimits'

export interface PuzzleRecord {
  id: string
  rating: number
}

export interface PuzzlePlayerRecord extends PuzzlePlayer {
  rushBest: number
}

export interface IPuzzleRepository {
  findPuzzle(puzzleId: string): Promise<PuzzleRecord | null>
  // Null for a student who never played a puzzle.
  findPlayer(userId: string): Promise<PuzzlePlayerRecord | null>
  hasAttempted(userId: string, puzzleId: string): Promise<boolean>
  // Rated puzzles solved clean in a row up to the last rated attempt (a miss or a hint ends it).
  solvedInARow(userId: string): Promise<number>
  // When the API last handed this puzzle to the student; null if it never did.
  servedAt(userId: string, puzzleId: string): Promise<Date | null>
  // The puzzle XP paid from `since` on (answers and quick runs), to hold the daily cap.
  puzzleXpSince(userId: string, since: Date): Promise<PuzzleXpEntry[]>
  // A quick run the API started for the student; null if there is none with this id.
  findRushRun(userId: string, runId: string): Promise<RushRunState | null>
}
