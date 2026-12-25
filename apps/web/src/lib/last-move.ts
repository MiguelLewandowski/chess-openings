import type { Square } from './board/squares'
import { ChessWrapper } from './chess'

interface LineMove {
  id: string
  parentId: string | null
  san: string
  fen: string
}

// The two squares the board keeps lit: where the move that led to the position came from and went
// to. Read from the line, never from what was last dragged on the board, so a move that was taken
// back leaves no trace and the other side's reply lights up too.
export function lastMoveSquares(moves: LineMove[], currentNodeId: string | null, initialFen: string): [Square, Square] | undefined {
  const move = moves.find((m) => m.id === currentNodeId)
  if (!move) return undefined
  const before = move.parentId === null ? initialFen : moves.find((m) => m.id === move.parentId)?.fen
  const played = before ? ChessWrapper.playMove(before, move.san)?.moveDetails : undefined
  return played && [played.from, played.to]
}
