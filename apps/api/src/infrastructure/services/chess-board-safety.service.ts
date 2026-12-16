import { Injectable } from '@nestjs/common'
import { Chess, type Move, type Square } from 'chess.js'
import { SAFETY_PIECE_VALUES, type BoardMove, type BoardPiece, type IBoardSafety, type SafetyColor, type SquareExchange } from '@chess-openings/domain'

const UCI = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/
// No exchange on one square is longer than the pieces on the board.
const MAX_CAPTURES = 32
// The king takes last: it can only take on a square nobody defends.
const capturerValue = (move: Move) => (move.piece === 'k' ? 100 : SAFETY_PIECE_VALUES[move.piece])

function load(fen: string): Chess | null {
  try {
    return new Chess(fen)
  } catch {
    return null
  }
}

// The legal captures on one square, in turn, each side with its least valuable piece. chess.js
// keeps it honest: a pinned piece cannot take, and a slider behind a piece that took joins in.
// En passant is left out: it takes a pawn on another square.
function exchangeOn(chess: Chess, square: Square): { captures: BoardPiece[]; promotes: boolean } {
  const captures: BoardPiece[] = []
  let promotes = false
  for (let i = 0; i < MAX_CAPTURES; i++) {
    // Only the pieces that attack the square can take there: asking each of them is far cheaper
    // than generating every move of the position.
    const options = chess
      .attackers(square, chess.turn())
      .flatMap((from) => chess.moves({ square: from, verbose: true }))
      .filter((m) => m.to === square && m.captured && !m.isEnPassant())
    if (options.length === 0) break
    const move = options.reduce((least, m) => (capturerValue(m) < capturerValue(least) ? m : least))
    if (move.promotion) promotes = true
    captures.push({ square: move.from, piece: move.piece })
    chess.move(move)
  }
  return { captures, promotes }
}

// The least valuable piece standing on `squares` (the king last), or null.
function cheapest(chess: Chess, squares: Square[]): BoardPiece | null {
  let best: BoardPiece | null = null
  for (const square of squares) {
    const piece = chess.get(square)
    if (!piece) continue
    const value = piece.type === 'k' ? 100 : SAFETY_PIECE_VALUES[piece.type]
    if (!best || value < (best.piece === 'k' ? 100 : SAFETY_PIECE_VALUES[best.piece])) best = { square, piece: piece.type }
  }
  return best
}

@Injectable()
export class ChessBoardSafety implements IBoardSafety {
  sideToMove(fen: string): SafetyColor | null {
    return load(fen)?.turn() ?? null
  }

  inCheck(fen: string): boolean {
    return load(fen)?.inCheck() ?? false
  }

  enPassant(fen: string): boolean {
    const chess = load(fen)
    if (!chess || fen.split(' ')[3] === '-') return false
    return chess.moves({ verbose: true }).some((m) => m.isEnPassant())
  }

  exchanges(fen: string, color: SafetyColor): SquareExchange[] | null {
    const chess = load(fen)
    if (!chess) return null
    let position = chess.fen()
    if (chess.turn() === color) {
      // The other side gets the move: only legal when nobody is in check.
      if (chess.inCheck()) return null
      const fields = position.split(' ')
      fields[1] = color === 'w' ? 'b' : 'w'
      fields[3] = '-'
      position = fields.join(' ')
      if (!load(position)) return null
    }
    const result: SquareExchange[] = []
    for (const row of chess.board()) {
      for (const cell of row) {
        if (!cell || cell.color !== color || cell.type === 'k') continue
        const board = load(position)
        if (!board) return null
        const attackerSquares = board.attackers(cell.square, board.turn())
        const defenders = board.attackers(cell.square, color).length
        const { captures, promotes } = exchangeOn(board, cell.square)
        result.push({
          target: { square: cell.square, piece: cell.type },
          captures,
          promotes,
          attackers: attackerSquares.length,
          defenders,
          blocker: captures.length === 0 ? cheapest(board, attackerSquares) : null,
        })
      }
    }
    return result
  }

  play(fen: string, uci: string): BoardMove | null {
    const match = UCI.exec(uci)
    const chess = load(fen)
    if (!match || !chess) return null
    try {
      const move = chess.move({ from: match[1], to: match[2], promotion: match[3] })
      return { fen: chess.fen(), uci: move.from + move.to + (move.promotion ?? ''), san: move.san, from: move.from, to: move.to }
    } catch {
      return null
    }
  }
}
