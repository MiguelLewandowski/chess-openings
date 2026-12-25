import type { PositionStatus } from '../entities/Challenge'

// The rules of chess a challenge needs. The domain decides what counts as a right answer
// (Challenge); the adapter knows the rules.

export interface ChallengeBoardMove {
  san: string
  from: string
  to: string
  byKing: boolean
  capture: boolean
  check: boolean
  mate: boolean
  // What the capture wins once the other side takes back as well as it can (see exchangeGain); 0
  // for a move that takes nothing, and never below 0.
  gain: number
}

export interface IChallengeBoard {
  // Why the position cannot happen in a game; null when it can.
  problem(fen: string): string | null
  status(fen: string): PositionStatus
  // Neither side has what it takes to mate.
  deadDraw(fen: string): boolean
  moves(fen: string): ChallengeBoardMove[]
  // The position after `san`; null when it cannot be played.
  play(fen: string, san: string): string | null
  // The pieces giving check to the side to move.
  checkers(fen: string): string[]
  // The squares the piece on `square` attacks, but those of its own side.
  attackedFrom(fen: string, square: string): string[]
  // The pieces the side to move can win.
  winnable(fen: string): string[]
}
