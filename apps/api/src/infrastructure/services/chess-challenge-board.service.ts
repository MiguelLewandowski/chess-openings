import { Injectable } from '@nestjs/common'
import { Chess, type Move, type Square } from 'chess.js'
import { SAFETY_PIECE_VALUES, exchangeGain, isInDanger, type ChallengeBoardMove, type IChallengeBoard, type PositionStatus, type SafetyPiece } from '@chess-openings/domain'
import { ChessBoardSafety } from './chess-board-safety.service'

const other = (color: 'w' | 'b') => (color === 'w' ? 'b' : 'w')

// The facts of a position for the challenges (see Challenge in the domain).
@Injectable()
export class ChessChallengeBoard implements IChallengeBoard {
  private readonly safety = new ChessBoardSafety()

  problem(fen: string): string | null {
    let chess: Chess
    try {
      chess = new Chess(fen)
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
    const waiting = other(chess.turn())
    const king = chess.findPiece({ type: 'k', color: waiting })[0]
    return king && chess.isAttacked(king, chess.turn()) ? 'o rei de quem não joga está em xeque' : null
  }

  status(fen: string): PositionStatus {
    const chess = new Chess(fen)
    if (chess.isCheckmate()) return 'mate'
    if (chess.isStalemate()) return 'stalemate'
    return chess.inCheck() ? 'check' : 'quiet'
  }

  deadDraw(fen: string): boolean {
    return new Chess(fen).isInsufficientMaterial()
  }

  moves(fen: string): ChallengeBoardMove[] {
    const chess = new Chess(fen)
    return chess.moves({ verbose: true }).map((move) => ({
      san: move.san,
      from: move.from,
      to: move.to,
      byKing: move.piece === 'k',
      capture: move.captured !== undefined,
      check: /[+#]$/.test(move.san),
      mate: move.san.endsWith('#'),
      gain: this.gain(move),
    }))
  }

  play(fen: string, san: string): string | null {
    try {
      return new Chess(fen).move(san).after
    } catch {
      return null
    }
  }

  checkers(fen: string): string[] {
    const chess = new Chess(fen)
    const king = chess.findPiece({ type: 'k', color: chess.turn() })[0]
    return king ? chess.attackers(king, other(chess.turn())) : []
  }

  attackedFrom(fen: string, square: string): string[] {
    const chess = new Chess(fen)
    const piece = chess.get(square as Square)
    if (!piece) return []
    return ALL_SQUARES.filter((target) => chess.attackers(target, piece.color).includes(square as Square) && chess.get(target)?.color !== piece.color)
  }

  winnable(fen: string): string[] {
    const exchanges = this.safety.exchanges(fen, other(new Chess(fen).turn())) ?? []
    return exchanges.filter(({ target, captures }) => isInDanger(target.piece, captures.map((c) => c.piece))).map(({ target }) => target.square)
  }

  // What the capture takes, less what the other side wins back on the same square.
  private gain(move: Move): number {
    if (!move.captured) return 0
    const landed: SafetyPiece = move.promotion ?? move.piece
    const promoted = move.promotion ? SAFETY_PIECE_VALUES[move.promotion] - SAFETY_PIECE_VALUES.p : 0
    const back = landed === 'k' ? undefined : this.safety.exchanges(move.after, move.color)?.find(({ target }) => target.square === move.to)
    const lost = back ? exchangeGain(landed, back.captures.map((c) => c.piece)) : 0
    return Math.max(0, SAFETY_PIECE_VALUES[move.captured] + promoted - lost)
  }
}

const ALL_SQUARES = [...'abcdefgh'].flatMap((file) => [...'12345678'].map((rank) => `${file}${rank}` as Square))
