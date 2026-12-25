import { Chess, type Move } from 'chess.js'
import { bareSan, moveLabel, sideToMove } from '@chess-openings/domain'

// Chess helpers of the course assistant. A position that does not read is a board without moves.

export function play(fen: string, san: string): Move | null {
  try {
    return new Chess(fen).move(san)
  } catch {
    return null
  }
}

const MEMORY_LIMIT = 2000
const memory = new Map<string, Move[]>()

// The check asks for the same boards many times over.
export function legalMoves(fen: string): Move[] {
  const known = memory.get(fen)
  if (known) return known
  let moves: Move[] = []
  try {
    moves = new Chess(fen).moves({ verbose: true })
  } catch {
    // Not a position: no moves.
  }
  if (memory.size >= MEMORY_LIMIT) memory.clear()
  memory.set(fen, moves)
  return moves
}

export const canPlay = (fen: string, san: string): boolean => legalMoves(fen).some((move) => bareSan(move.san) === bareSan(san))

// The same position with the other side to move: "what is he threatening?". Null in check, when
// passing is not possible.
export function passTurn(fen: string): string | null {
  try {
    if (new Chess(fen).inCheck()) return null
    const [pieces, side, castling, , halfmoves, number] = fen.split(' ')
    const passed = [pieces, side === 'w' ? 'b' : 'w', castling, '-', halfmoves, side === 'b' ? Number(number) + 1 : number].join(' ')
    return new Chess(passed).fen()
  } catch {
    return null
  }
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }

// White's material minus Black's.
export function materialOf(fen: string): number {
  return [...fen.split(' ')[0]].reduce((sum, letter) => {
    const value = VALUE[letter.toLowerCase()] ?? 0
    return sum + (letter === letter.toLowerCase() ? -value : value)
  }, 0)
}

export function pieceOn(fen: string, square: string): string | null {
  const row = fen.split(' ')[0].split('/')[8 - Number(square[1])] ?? ''
  let column = 0
  for (const letter of row) {
    if (/\d/.test(letter)) column += Number(letter)
    else {
      if (column === square.charCodeAt(0) - 97) return letter.toLowerCase()
      column++
    }
  }
  return null
}

export function positionsAlong(fen: string, sans: readonly string[]): string[] {
  const positions: string[] = []
  let current = fen
  for (const san of sans) {
    const move = play(current, san)
    if (!move) break
    current = move.after
    positions.push(current)
  }
  return positions
}

// "5.b3 Nc6 6.O-O"
export function numberedLine(fen: string, sans: readonly string[]): string {
  const written: string[] = []
  let current = fen
  for (const san of sans) {
    const move = play(current, san)
    if (!move) break
    written.push(sideToMove(current) === 'w' || written.length === 0 ? moveLabel(current, move.san) : move.san)
    current = move.after
  }
  return written.join(' ')
}
