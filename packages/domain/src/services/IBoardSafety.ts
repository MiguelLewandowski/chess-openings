import type { SafetyColor, SafetyPiece } from '../entities/SafetyDrill'

// The rules of chess the safety drill needs: whose move it is, who can legally capture what, and
// playing a move. The domain decides what is "in danger" (SafetyDrill); the adapter knows the rules.

export interface BoardPiece {
  square: string
  piece: SafetyPiece
}

export interface SquareExchange {
  target: BoardPiece
  // The legal captures on the target's square, in turn: the attacker's side first, each side with
  // its least valuable piece able to take. Empty when nobody can take the piece.
  captures: BoardPiece[]
  // How many pieces of each side attack the square right now (pinned ones included), for the
  // "2 attack, 1 defends" count a beginner makes.
  attackers: number
  defenders: number
  // A capture in the sequence promotes a pawn: the piece values no longer tell the story.
  promotes?: boolean
  // With no capture possible, a piece that attacks the square anyway but may not take there: a
  // pinned piece, or the king facing a defended square. Null or absent otherwise.
  blocker?: BoardPiece | null
}

export interface BoardMove {
  // The position after the move.
  fen: string
  uci: string
  san: string
  from: string
  to: string
}

export interface IBoardSafety {
  // Null when the FEN is not a legal position.
  sideToMove(fen: string): SafetyColor | null
  inCheck(fen: string): boolean
  // The side to move has a legal en passant capture: a pawn taken off another square, which the
  // exchange on one square does not see.
  enPassant(fen: string): boolean
  // The exchanges on every piece of `color` but the king, as if the other side were to move. Null
  // when that cannot be asked: an illegal FEN, or `color` to move while in check (handing the
  // move over would leave a king in check).
  exchanges(fen: string, color: SafetyColor): SquareExchange[] | null
  // `uci` played from `fen`; null when it is not legal there.
  play(fen: string, uci: string): BoardMove | null
}
