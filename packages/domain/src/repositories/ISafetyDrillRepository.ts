import type { SafetyKind } from '../entities/SafetyDrill'
import type { SM2Result } from '../entities/UserProgress'

// Where a safety card's position comes from: a Lichess puzzle, the position before the
// opponent's move and the moves in UCI (the opponent's first).
export interface SafetySource {
  fen: string
  moves: string[]
}

export interface SafetyCardState {
  id: string
  kind: SafetyKind
  source: SafetySource
  sm2: SM2Result
  // When the API last handed the card out; null if it never did.
  servedAt: Date | null
}

export interface ISafetyDrillRepository {
  // The student's card; null when it does not exist or is someone else's.
  findState(userId: string, cardId: string): Promise<SafetyCardState | null>
}
