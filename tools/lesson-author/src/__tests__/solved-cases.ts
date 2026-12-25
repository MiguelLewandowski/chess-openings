// The solved positions the tests judge, each with the course's move and what the exercise says before
// it. record-solved.ts saves the real
// answers of the tablebase for them.
interface Case {
  fen: string
  san: string
  prompt?: string
}

export const STALEMATE_TRAP = { fen: 'k7/8/8/1K6/8/8/8/2Q5 w - - 0 1', san: 'Kb6' }
export const STALEMATE_CHECK = { fen: '1k6/8/1K6/8/8/8/8/2Q5 w - - 2 2', san: 'Qc7+', prompt: 'Dê xeque sem afogar.' }
export const LADDER = { fen: '8/8/5k2/6R1/7R/8/8/K7 w - - 0 1', san: 'Ra5' }
export const MATE_NOW = { fen: '1k6/6R1/7R/8/8/8/8/K7 w - - 0 1', san: 'Rh8#' }
export const SQUARE = { fen: 'K7/8/8/8/6P1/1k6/8/8 b - - 0 1', san: 'Kc4' }
export const OUTSIDE_PASSER = { fen: '8/8/8/1p2k3/1P5P/4K3/8/8 w - - 0 1', san: 'h5' }
export const LOOSE_ROOK = { fen: 'r7/6k1/8/P6p/8/8/6KP/1R6 w - - 0 1', san: 'Ra1' }
export const LOST = { fen: '3rk3/7R/4K3/4P3/8/8/8/8 b - - 0 1', san: 'Kf8' }

export const CASES: Case[] = [STALEMATE_TRAP, STALEMATE_CHECK, LADDER, MATE_NOW, SQUARE, OUTSIDE_PASSER, LOOSE_ROOK, LOST]
