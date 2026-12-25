import { isOddsStart } from '@chess-openings/domain'
import { moveRows, type SparringColor } from './sparring'

// Pure helpers of the game screen (the bars above and below the board and the move panel).

export interface MoveCell {
  // Index of the position after this move in the game's list of positions (0 is the start).
  ply: number
  san: string
}

export interface MoveGridRow {
  number: number
  white: MoveCell | null
  black: MoveCell | null
}

// The two-column move list (1. e4 e5), each move with the ply it leads to, so a click shows
// that position. Numbers follow the starting position's own counter (see moveRows).
export function moveGrid(moves: string[], startFen: string): MoveGridRow[] {
  const offset = startFen.split(' ')[1] === 'b' ? 1 : 0
  return moveRows(moves, startFen).map((row, i) => ({
    number: row.number,
    white: row.white === null ? null : { ply: 2 * i + 1 - offset, san: row.white },
    black: row.black === null ? null : { ply: 2 * i + 2 - offset, san: row.black },
  }))
}

export type CapturedRole = 'p' | 'n' | 'b' | 'r' | 'q'

const ROLES: CapturedRole[] = ['p', 'n', 'b', 'r', 'q']
const FULL_SET: Record<CapturedRole, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 }
const VALUE: Record<CapturedRole, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }

export interface MaterialSide {
  // The opponent's pieces this side took, cheapest first.
  captured: CapturedRole[]
  // Points ahead (pawn 1, minor piece 3, rook 5, queen 9); 0 for the side behind or level.
  advantage: number
}

function countPieces(fen: string): Record<SparringColor, Record<CapturedRole, number>> {
  const count = { white: { p: 0, n: 0, b: 0, r: 0, q: 0 }, black: { p: 0, n: 0, b: 0, r: 0, q: 0 } }
  for (const char of fen.split(' ')[0]) {
    const role = char.toLowerCase() as CapturedRole
    if (ROLES.includes(role)) count[char === role ? 'black' : 'white'][role]++
  }
  return count
}

// What each side took and who is ahead, read from the position alone: a game that starts from
// the end of a lesson already shows the trades made in the lesson, like on Chess.com. A
// promoted piece is material, but never a negative capture. In a game that starts with fewer pieces
// nobody took them, and being ahead is how it starts: only what was taken since shows.
export function material(fen: string, startFen?: string): Record<SparringColor, MaterialSide> {
  const count = countPieces(fen)
  const odds = startFen !== undefined && isOddsStart(startFen)
  const had = odds ? countPieces(startFen) : { white: FULL_SET, black: FULL_SET }
  const points = (side: SparringColor) => ROLES.reduce((sum, role) => sum + VALUE[role] * count[side][role], 0)
  const taken = (from: SparringColor) => ROLES.flatMap((role) => Array<CapturedRole>(Math.max(0, had[from][role] - count[from][role])).fill(role))
  const diff = odds ? 0 : points('white') - points('black')
  return {
    white: { captured: taken('black'), advantage: Math.max(0, diff) },
    black: { captured: taken('white'), advantage: Math.max(0, -diff) },
  }
}

// The arrow keys over the move list: one move back or forward, or the start (up, Home) and the
// last move (down, End), as on Lichess. Null for any other key.
export function stepView(key: string, viewed: number, last: number): number | null {
  switch (key) {
    case 'ArrowLeft':
      return Math.max(0, viewed - 1)
    case 'ArrowRight':
      return Math.min(last, viewed + 1)
    case 'ArrowUp':
    case 'Home':
      return 0
    case 'ArrowDown':
    case 'End':
      return last
    default:
      return null
  }
}

export type ColorChoice = SparringColor | 'random'

export function pickColor(choice: ColorChoice, random: () => number): SparringColor {
  if (choice !== 'random') return choice
  return random() < 0.5 ? 'white' : 'black'
}

// No game named in the address: neither a position from a lesson (`fen`) nor the picker's own
// "play" (`n`). The page opens on the student's rung, or on the opponent picker.
export function isLobby(params: { fen?: string; n?: string; from?: string }): boolean {
  return !params.fen && !params.n
}
