import type { GamePly } from '../entities/GameBook'
import type { SparringEnding } from '../entities/SparringGame'

export interface ReplayedSparringGame {
  // Moves the student made (the engine's replies are not counted).
  studentMoves: number
  // How the position on the board ended; a resign is the student's word, not the board's.
  ending: Exclude<SparringEnding, 'resigned'>
  plies: GamePly[]
}

// Plays the reported moves again under the rules of chess: the browser only says what happened,
// and a list of illegal moves (or a made-up mate) pays nothing.
export interface ISparringReplayer {
  // Null when the start position or any move is not legal. `moves` are UCI ("e2e4", "e7e8q").
  replay(startFen: string, moves: string[], player: 'white' | 'black'): ReplayedSparringGame | null
}
