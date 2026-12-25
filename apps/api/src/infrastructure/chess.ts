import { Chess } from 'chess.js'
import type { Move } from 'chess.js'

export const ChessWrapper = {
  // Why the position is not one; null when it is.
  fenProblem(fen: string): string | null {
    try { new Chess(fen); return null } catch (error) { return error instanceof Error ? error.message : String(error) }
  },

  playMove(fen: string, move: string | { from: string; to: string; promotion?: string }): { newFen: string; moveDetails: Move } | null {
    try {
      const game = new Chess(fen)
      const moveDetails = game.move(move)
      return { newFen: game.fen(), moveDetails }
    } catch { return null }
  },

  STARTING_FEN: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
}
