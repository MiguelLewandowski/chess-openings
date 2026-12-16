import { SAFETY_PIECE_VALUES, type BoardPiece, type SafetyAttemptOutcome, type SafetyKind, type SafetyPieceVerdict } from '@chess-openings/domain'

// The geometry of the safety drill's board: the squares in the order the student sees them, the
// centre of each square for the arrows, and the arrow keys. Pure, so the board stays thin.

export type Orientation = 'white' | 'black'

const FILES = 'abcdefgh'

export function boardSquares(orientation: Orientation): string[] {
  const squares: string[] = []
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const file = orientation === 'white' ? col : 7 - col
      const rank = orientation === 'white' ? 8 - row : row + 1
      squares.push(`${FILES[file]}${rank}`)
    }
  }
  return squares
}

// The centre of a square on an 8x8 grid (top left is 0,0), as the student sees the board.
export function squareCenter(square: string, orientation: Orientation): { x: number; y: number } {
  const file = FILES.indexOf(square[0])
  const rank = Number(square[1]) - 1
  return orientation === 'white' ? { x: file + 0.5, y: 7 - rank + 0.5 } : { x: 7 - file + 0.5, y: rank + 0.5 }
}

const STEP: Record<string, { x: number; y: number }> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
}

// The square next to `square` in the arrow's direction on the screen; the same square at the edge.
export function stepSquare(square: string, key: string, orientation: Orientation): string {
  const step = STEP[key]
  if (!step) return square
  const squares = boardSquares(orientation)
  const index = squares.indexOf(square)
  const x = (index % 8) + step.x
  const y = Math.floor(index / 8) + step.y
  if (x < 0 || x > 7 || y < 0 || y > 7) return square
  return squares[y * 8 + x]
}

// act: the student's own capture (green, "do it"). danger: the opponent's capture. defend: the
// piece that keeps a tapped piece safe.
export type ArrowTone = 'act' | 'danger' | 'defend'

export interface BoardArrow {
  from: string
  to: string
  tone: ArrowTone
}

// After the answer: who takes each piece in danger, and who defends each safe piece the student
// tapped (the reason it was safe).
export function safetyArrows(outcome: Pick<SafetyAttemptOutcome, 'answer' | 'extra' | 'pieces'>, kind: SafetyKind): BoardArrow[] {
  const arrows: BoardArrow[] = []
  for (const square of outcome.answer) {
    const piece = outcome.pieces.find((p) => p.square === square)
    if (piece?.attacker) arrows.push({ from: piece.attacker.square, to: square, tone: kind === 'win' ? 'act' : 'danger' })
  }
  for (const square of outcome.extra) {
    const piece = outcome.pieces.find((p) => p.square === square)
    if (piece?.defender) arrows.push({ from: piece.defender.square, to: square, tone: 'defend' })
  }
  return arrows
}

// Why a piece in danger falls, in the words a beginner counts with. A cheaper attacker wins
// whatever defends the piece; otherwise it is the defenders that can really take back (an x-ray
// counts, a pinned piece does not).
export type DangerReason =
  | { kind: 'cheaper'; attacker: BoardPiece }
  | { kind: 'undefended'; attacker: BoardPiece }
  | { kind: 'outnumbered'; attacker: BoardPiece; retakers: number }

export function dangerReason(piece: SafetyPieceVerdict): DangerReason | null {
  const { attacker } = piece
  if (!attacker) return null
  if (piece.retakers > 0 && SAFETY_PIECE_VALUES[attacker.piece] < SAFETY_PIECE_VALUES[piece.piece]) return { kind: 'cheaper', attacker }
  if (piece.retakers === 0) return { kind: 'undefended', attacker }
  return { kind: 'outnumbered', attacker, retakers: piece.retakers }
}

// Why a piece the student tapped was safe after all.
export type SafeReason = { kind: 'not-attacked' } | { kind: 'pinned'; blocker: BoardPiece } | { kind: 'king' } | { kind: 'defended'; defender: BoardPiece }

export function safeReason(piece: SafetyPieceVerdict | undefined): SafeReason {
  if (!piece) return { kind: 'not-attacked' }
  if (piece.blocker) return piece.blocker.piece === 'k' ? { kind: 'king' } : { kind: 'pinned', blocker: piece.blocker }
  if (piece.defender) return { kind: 'defended', defender: piece.defender }
  return { kind: 'not-attacked' }
}
