import { Chess, type Square } from 'chess.js'
import type { PuzzleMoveNode } from '@chess-openings/domain'

export interface PuzzleTree {
  playerColor: 'white' | 'black'
  moves: PuzzleMoveNode[]
}

// A Lichess puzzle as a line the board can play. The FEN is the position BEFORE the opponent's
// move: Moves[0] is the opponent's mistake, played on its own, and the student answers from
// Moves[1] on. The last move, when it mates, accepts any mate (Lichess does the same): the other
// mates become siblings of the expected one. Returns null for a line chess.js finds illegal.
// `alternatives: false` skips the search for the other mates: the importer only needs to know the
// line is legal.
export function buildPuzzleTree(fen: string, uciMoves: string[], { alternatives = true }: { alternatives?: boolean } = {}): PuzzleTree | null {
  let chess: Chess
  try {
    chess = new Chess(fen)
  } catch {
    return null
  }
  const playerColor: 'white' | 'black' = chess.turn() === 'w' ? 'black' : 'white'
  const moves: PuzzleMoveNode[] = []
  let parentId: string | null = null

  for (const [index, uci] of uciMoves.entries()) {
    const before = chess.fen()
    const move = playUci(chess, uci)
    if (!move) return null
    const id = `m${index}`
    const isOpponentResponse = index % 2 === 0
    moves.push({ id, san: move.san, fen: chess.fen(), parentId, isOpponentResponse })

    if (alternatives && !isOpponentResponse && index === uciMoves.length - 1 && chess.isCheckmate()) {
      for (const other of otherMates(before, move.san)) moves.push({ ...other, id: `${id}-${other.san}`, parentId, isOpponentResponse: false })
    }
    parentId = id
  }
  return moves.length >= 2 ? { playerColor, moves } : null
}

function playUci(chess: Chess, uci: string) {
  try {
    return chess.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: uci[4] })
  } catch {
    return null
  }
}

function otherMates(fen: string, expectedSan: string): { san: string; fen: string }[] {
  const chess = new Chess(fen)
  // chess.js already writes "#" on a mating move: only those are played, to get their position.
  return chess
    .moves({ verbose: true })
    .filter((move) => move.san.endsWith('#') && move.san !== expectedSan)
    .map((move) => ({ san: move.san, fen: move.after }))
}
