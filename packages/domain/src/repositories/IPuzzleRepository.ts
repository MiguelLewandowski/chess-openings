import type { PuzzlePlayer } from '../entities/PuzzleRating'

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
  // Puzzles solved clean in a row up to the last attempt (a miss or a hint ends the run).
  solvedInARow(userId: string): Promise<number>
}
