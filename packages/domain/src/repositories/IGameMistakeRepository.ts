import type { GameMistakeKind, GameMistakePiece } from '../entities/GameMistake'
import type { SM2Result } from '../entities/UserProgress'
import type { GamePlatform } from '../services/IGameHistorySource'

export interface NewGameMistake {
  platform: GamePlatform
  gameId: string
  gameUrl: string | null
  ply: number
  fen: string
  playedMove: string
  playedSan: string
  bestMove: string
  bestSan: string
  kind: GameMistakeKind
  piece: GameMistakePiece | null
}

export interface GameMistakeState {
  id: string
  sm2: SM2Result
  // When the API last handed the card to the student; null if it never did.
  servedAt: Date | null
}

export interface IGameMistakeRepository {
  // Stores the cards the student does not have yet (same platform, game and ply); returns how many
  // were new.
  saveNew(userId: string, mistakes: NewGameMistake[]): Promise<number>
  // The student's card; null when it does not exist or is someone else's.
  findState(userId: string, mistakeId: string): Promise<GameMistakeState | null>
}
