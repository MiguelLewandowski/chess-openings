import type { SM2Result } from '../entities/UserProgress'
import type { PieceColor } from '../services/IGameHistorySource'

// SUGGESTED: one of the answers the page offered. OWN: played on the board. GAMES: read from the
// student's own games and confirmed by them.
export const REPERTOIRE_MOVE_SOURCES = ['SUGGESTED', 'OWN', 'GAMES'] as const
export type RepertoireMoveSource = (typeof REPERTOIRE_MOVE_SOURCES)[number]

export interface ChosenMove {
  color: PieceColor
  // The position it answers and the one it leads to (positionKey).
  key: string
  next: string
  // The way to the position from the first move, SAN: the practice plays it, not a photo.
  line: readonly string[]
  san: string
  source: RepertoireMoveSource
  chosenAt: Date
}

export interface RepertoireMoveState {
  id: string
  sm2: SM2Result
  // When the API last handed the card to the student; null if it never did.
  servedAt: Date | null
}

export interface IRepertoireRepository {
  // The move the student has kept for the position with this side; null without one.
  findSan(userId: string, position: { color: PieceColor; key: string }): Promise<string | null>
  // One move per side and position. `nextReview` starts its schedule over; null leaves the one it has.
  save(userId: string, move: ChosenMove, nextReview: Date | null): Promise<{ id: string; nextReview: Date }>
  // The student's card; null when it does not exist or is someone else's.
  findState(userId: string, moveId: string): Promise<RepertoireMoveState | null>
}
