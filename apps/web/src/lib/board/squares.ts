// The board as the player sees it: columns from the left and rows from the top, both 0 to 7,
// whichever side is at the bottom. Everything drawn or touched on a board goes through here.

type FileLetter = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h'
type RankDigit = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8'
export type Square = `${FileLetter}${RankDigit}`
export type Side = 'white' | 'black'

export interface Point {
  x: number
  y: number
}

const FILES = 'abcdefgh'

const onBoard = (n: number) => n >= 0 && n < 8

export function squareAt(column: number, row: number, side: Side): Square | null {
  if (!onBoard(column) || !onBoard(row)) return null
  return `${FILES[side === 'white' ? column : 7 - column]}${side === 'white' ? 8 - row : row + 1}` as Square
}

export function cellOf(square: Square, side: Side): { column: number; row: number } {
  const file = FILES.indexOf(square[0])
  const rank = Number(square[1])
  return side === 'white' ? { column: file, row: 8 - rank } : { column: 7 - file, row: rank - 1 }
}

// The centre of a square, in squares from the top left corner.
export function centreOf(square: Square, side: Side): Point {
  const { column, row } = cellOf(square, side)
  return { x: column + 0.5, y: row + 0.5 }
}

// The square under a finger or a pointer; null outside the board.
export function squareUnder(point: Point, board: { left: number; top: number; width: number }, side: Side): Square | null {
  const unit = board.width / 8
  return squareAt(Math.floor((point.x - board.left) / unit), Math.floor((point.y - board.top) / unit), side)
}

const STEPS: Record<string, readonly [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }

export const isArrowKey = (key: string) => key in STEPS

// Where an arrow key leads on the screen; the same square at the edge.
export function squareBeside(square: Square, key: string, side: Side): Square {
  const { column, row } = cellOf(square, side)
  const [x, y] = STEPS[key] ?? [0, 0]
  return squareAt(column + x, row + y, side) ?? square
}
