import type { PlayRival } from '../entities/Challenge'
import { SAFETY_PIECE_VALUES } from '../entities/SafetyDrill'

// A board of numbers for looking ahead: one arrow looks at thousands of positions, and a full
// set of rules would take seconds. The student always plays up the board with positive pieces; a student with
// the black ones is read upside down. No castling and no en passant: the arrow never needs them.

export const PAWN = 1
export const KNIGHT = 2
export const BISHOP = 3
export const ROOK = 4
export const QUEEN = 5
export const KING = 6

const LETTERS = ['', 'p', 'n', 'b', 'r', 'q', 'k'] as const
const VALUE = LETTERS.map((letter) => (letter ? SAFETY_PIECE_VALUES[letter] : 0))
const STRAIGHT = [16, -16, 1, -1]
const DIAGONAL = [17, 15, -17, -15]
export const NEAR = [...STRAIGHT, ...DIAGONAL]
const JUMPS = [33, 31, 18, 14, -33, -31, -18, -14]
const STEPS: readonly number[][] = [[], [], JUMPS, DIAGONAL, STRAIGHT, NEAR, NEAR]

// Squares are 16 × rank + file: a step off the board always lands on a number with bit 0x88.
export const onBoard = (square: number) => (square & 0x88) === 0
export const fileOf = (square: number) => square & 7
export const rankOf = (square: number) => square >> 4
export const apart = (a: number, b: number) => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)))
const fromCentre = (square: number) => Math.abs(fileOf(square) - 3.5) + Math.abs(rankOf(square) - 3.5)

type Side = 1 | -1
export interface Step {
  from: number
  to: number
  taken: number
  promotes: boolean
}

export interface CoachBoard {
  squares: Int8Array
  // Where the kings stand: the student's and the rival's.
  king: number
  prey: number
  // The student has the black pieces.
  flipped: boolean
}

export function readBoard(fen: string, student: 'w' | 'b'): CoachBoard {
  const board: CoachBoard = { squares: new Int8Array(128), king: -1, prey: -1, flipped: student === 'b' }
  fen.split(' ')[0].split('/').forEach((row, down) => {
    let file = 0
    for (const char of row) {
      if (char >= '1' && char <= '8') {
        file += Number(char)
        continue
      }
      const kind = LETTERS.indexOf(char.toLowerCase() as (typeof LETTERS)[number])
      const own = (char === char.toUpperCase()) === (student === 'w')
      const square = 16 * (board.flipped ? down : 7 - down) + file++
      board.squares[square] = own ? kind : -kind
      if (kind === KING) board[own ? 'king' : 'prey'] = square
    }
  })
  return board
}

export const nameOf = ({ flipped }: CoachBoard, square: number) => `${String.fromCharCode(97 + fileOf(square))}${flipped ? 8 - rankOf(square) : rankOf(square) + 1}`

export function doStep(board: CoachBoard, { from, to, promotes }: Step): void {
  const piece = board.squares[from]
  board.squares[from] = 0
  board.squares[to] = promotes ? QUEEN * Math.sign(piece) : piece
  if (piece === KING) board.king = to
  else if (piece === -KING) board.prey = to
}

export function undoStep(board: CoachBoard, { from, to, taken, promotes }: Step): void {
  const piece = promotes ? PAWN * Math.sign(board.squares[to]) : board.squares[to]
  board.squares[from] = piece
  board.squares[to] = taken
  if (piece === KING) board.king = from
  else if (piece === -KING) board.prey = from
}

export function attacked({ squares }: CoachBoard, square: number, by: Side): boolean {
  for (const step of [15, 17]) if (onBoard(square - step * by) && squares[square - step * by] === PAWN * by) return true
  for (const step of JUMPS) if (onBoard(square + step) && squares[square + step] === KNIGHT * by) return true
  for (let i = 0; i < 8; i++) {
    const step = NEAR[i]
    let at = square + step
    if (onBoard(at) && squares[at] === KING * by) return true
    while (onBoard(at) && squares[at] === 0) at += step
    if (!onBoard(at)) continue
    const piece = squares[at] * by
    if (piece === QUEEN || piece === (i < 4 ? ROOK : BISHOP)) return true
  }
  return false
}

export const inCheck = (board: CoachBoard, side: Side) => attacked(board, side === 1 ? board.king : board.prey, side === 1 ? -1 : 1)

export function legalSteps(board: CoachBoard, side: Side): Step[] {
  const { squares } = board
  const steps: Step[] = []
  const add = (from: number, to: number, promotes = false) => {
    const step = { from, to, taken: squares[to], promotes }
    doStep(board, step)
    if (!inCheck(board, side)) steps.push(step)
    undoStep(board, step)
  }
  for (let from = 0; from < 120; from++) {
    if (!onBoard(from)) continue
    const kind = squares[from] * side
    if (kind <= 0) continue
    if (kind === PAWN) {
      const ahead = 16 * side
      const last = rankOf(from + ahead) === (side === 1 ? 7 : 0)
      if (squares[from + ahead] === 0) {
        add(from, from + ahead, last)
        if (rankOf(from) === (side === 1 ? 1 : 6) && squares[from + 2 * ahead] === 0) add(from, from + 2 * ahead)
      }
      for (const to of [from + ahead - 1, from + ahead + 1]) if (onBoard(to) && squares[to] * side < 0) add(from, to, last)
      continue
    }
    for (const step of STEPS[kind]) {
      for (let to = from + step; onBoard(to); to += step) {
        if (squares[to] * side > 0) break
        add(from, to)
        if (squares[to] !== 0 || kind === KNIGHT || kind === KING) break
      }
    }
  }
  return steps
}

// What `rivalReply` may answer, all of it: with its rules, and none of its luck. Null: it passes.
export function rivalSteps(board: CoachBoard, rival: PlayRival, options: Step[]): (Step | null)[] {
  if (rival === 'still' && !inCheck(board, -1)) return [null]
  if (rival !== 'defends') return options
  const takes = options.filter(({ taken }) => taken !== 0)
  if (takes.length > 0) return highest(takes, ({ taken }) => VALUE[taken])
  const walks = options.filter(({ from }) => from === board.prey)
  return walks.length > 0 ? highest(walks, ({ to }) => -fromCentre(to)) : options
}

function highest(steps: Step[], value: (step: Step) => number): Step[] {
  const top = Math.max(...steps.map(value))
  return steps.filter((step) => value(step) === top)
}

export const keyOf = ({ squares }: CoachBoard) => {
  let key = ''
  for (let square = 0; square < 120; square++) if (squares[square] !== 0) key += String.fromCharCode(square * 16 + squares[square] + 8)
  return key
}
