import { boardFromFen, type PieceColor, type PieceType } from '../fen'
import { cellOf, squareAt, type Side, type Square } from './squares'

// What stands on the board, piece by piece. A piece keeps its `id` from one position to the next,
// so the element that draws it is the same one and slides to the new square; that is all the
// movement there is.

export type PieceCode = `${PieceColor}${PieceType}`

export interface StandingPiece {
  id: string
  code: PieceCode
  square: Square
  // It has just arrived here: drawn over the others on its way.
  moved: boolean
}

export interface Scene {
  fen: string
  side: Side
  turn: number
  pieces: StandingPiece[]
  // Captured by the last move, still drawn while they fade.
  taken: StandingPiece[]
}

export function readPosition(fen: string): Map<Square, PieceCode> {
  const position = new Map<Square, PieceCode>()
  boardFromFen(fen).forEach((rank, row) =>
    rank.forEach((piece, column) => {
      const square = squareAt(column, row, 'white')
      if (piece && square) position.set(square, `${piece.color}${piece.type}`)
    }),
  )
  return position
}

export function setScene(fen: string, side: Side, turn = 0): Scene {
  const pieces = [...readPosition(fen)].map(([square, code]) => ({ id: `${turn}${square}`, code, square, moved: false }))
  return { fen, side, turn, pieces, taken: [] }
}

// Whether a piece could go from one square to the other on an empty board. A pawn also goes
// backwards, because the line can be walked back.
function reaches(type: string, from: Square, to: Square): boolean {
  const a = cellOf(from, 'white')
  const b = cellOf(to, 'white')
  const across = Math.abs(a.column - b.column)
  const along = Math.abs(a.row - b.row)
  const straight = across === 0 || along === 0
  switch (type) {
    case 'p':
      return across === 0 ? along <= 2 : across === 1 && along === 1
    case 'n':
      return across * along === 2
    case 'b':
      return across === along
    case 'r':
      return straight
    case 'q':
      return straight || across === along
    default:
      return Math.max(across, along) === 1 || (along === 0 && across === 2)
  }
}

// How `piece` could have become `code` on `square`: 1 the same piece, 2 a promotion (or its undoing).
function kinship(piece: StandingPiece, code: PieceCode, square: Square): number {
  if (piece.code[0] !== code[0]) return 0
  if (piece.code === code) return reaches(code[1], piece.square, square) ? 1 : 0
  const atTheEnd = (s: Square) => s[1] === '1' || s[1] === '8'
  const promoted = piece.code[1] === 'p' ? atTheEnd(square) : code[1] === 'p' && atTheEnd(piece.square)
  return promoted && reaches('p', piece.square, square) ? 2 : 0
}

// A move of each side, one of them castling, is the most a step along a game changes.
const MOST_MOVED = 5
const MOST_TAKEN = 2

// The next position on the same board. When it follows from the one before (a move or two, forwards
// or back), the pieces keep their identity; any other position is simply set up.
export function nextScene(scene: Scene, fen: string, side: Side): Scene {
  const turn = scene.turn + 1
  if (side !== scene.side) return setScene(fen, side, turn)

  const arriving = readPosition(fen)
  const leaving: StandingPiece[] = []
  for (const piece of scene.pieces) {
    if (arriving.get(piece.square) === piece.code) arriving.delete(piece.square)
    else leaving.push(piece)
  }

  const heading = new Map<string, { square: Square; code: PieceCode }>()
  for (const wanted of [1, 2]) {
    for (const [square, code] of arriving) {
      const mover = leaving.find((piece) => !heading.has(piece.id) && kinship(piece, code, square) === wanted)
      if (!mover) continue
      heading.set(mover.id, { square, code })
      arriving.delete(square)
    }
  }
  const taken = leaving.filter((piece) => !heading.has(piece.id))
  if (heading.size > MOST_MOVED || taken.length > MOST_TAKEN || arriving.size > MOST_TAKEN) return setScene(fen, side, turn)

  // In the same order as before: an element moved in the page would lose its slide.
  const gone = new Set(taken.map((piece) => piece.id))
  const pieces = scene.pieces
    .filter((piece) => !gone.has(piece.id))
    .map((piece) => {
      const next = heading.get(piece.id)
      return next ? { ...piece, ...next, moved: true } : piece.moved ? { ...piece, moved: false } : piece
    })
  const back = [...arriving].map(([square, code]) => ({ id: `${turn}${square}`, code, square, moved: false }))
  return { fen, side, turn, pieces: [...pieces, ...back], taken }
}
