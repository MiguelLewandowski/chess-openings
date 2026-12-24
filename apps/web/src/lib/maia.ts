import { Chess, type Move } from 'chess.js'

// Maia (https://github.com/CSSLab/maia-chess) is a small network trained to play what people of a
// given rating play, not the best move. This file is what surrounds it, pure and testable: the
// position as the 112 planes of 8x8 that lc0 networks read, and the 1858 moves they answer with.
// Everything is seen from the side to move, so with Black the board is turned upside down.

const PLANES = 112
const HISTORY = 8
const PLANES_PER_POSITION = 13
const PIECES = 'pnbrqk'
const START = new Chess().fen()

export const MAIA_INPUT_SHAPE = [1, PLANES, 8, 8] as const

const FILES = 'abcdefgh'
const square = (file: number, rank: number) => FILES[file] + (rank + 1)

// The moves in the network's order: every queen or knight move between two squares, then the
// promotions but to a knight, which is written as the plain move.
function buildVocabulary(): Map<string, number> {
  const moves: string[] = []
  for (let r = 0; r < 8; r++)
    for (let f = 0; f < 8; f++)
      for (let toR = 0; toR < 8; toR++)
        for (let toF = 0; toF < 8; toF++) {
          const dr = Math.abs(toR - r)
          const df = Math.abs(toF - f)
          if (dr + df === 0) continue
          if (dr === 0 || df === 0 || dr === df || dr + df === 3) moves.push(square(f, r) + square(toF, toR))
        }
  for (let f = 0; f < 8; f++)
    for (const toF of [f - 1, f, f + 1]) if (toF >= 0 && toF < 8) for (const piece of 'qrb') moves.push(square(f, 6) + square(toF, 7) + piece)
  return new Map(moves.map((move, index) => [move, index]))
}

export const MAIA_MOVES: ReadonlyMap<string, number> = buildVocabulary()

// `history`: the positions of the game up to the one to play, oldest first (the last 8 count).
export function encodePositions(history: readonly string[]): Float32Array {
  const recent = history.slice(-HISTORY)
  const fen = recent[recent.length - 1]
  const [, side, castling, , halfmoves] = fen.split(' ')
  const black = side === 'b'
  const planes = new Float32Array(PLANES * 64)
  const fill = (plane: number, value: number) => planes.fill(value, plane * 64, (plane + 1) * 64)

  for (let back = 0; back < HISTORY; back++) {
    // Before the first move there is nothing; a game that begins from another position had a past
    // nobody told us about, and its oldest position stands for it.
    if (back >= recent.length && recent[0] === START) break
    const position = new Chess(recent[Math.max(0, recent.length - 1 - back)])
    for (const row of position.board())
      for (const piece of row) {
        if (!piece) continue
        const plane = back * PLANES_PER_POSITION + PIECES.indexOf(piece.type) + (piece.color === side ? 0 : 6)
        const rank = Number(piece.square[1]) - 1
        planes[(plane * 8 + (black ? 7 - rank : rank)) * 8 + FILES.indexOf(piece.square[0])] = 1
      }
  }

  const rights = black ? 'qkQK' : 'QKqk'
  for (let i = 0; i < rights.length; i++) if (castling.includes(rights[i])) fill(104 + i, 1)
  if (black) fill(108, 1)
  fill(109, Number(halfmoves))
  fill(111, 1)
  return planes
}

// A legal move in the network's words: from the mover's side, castling as king takes rook.
function networkMove(move: Move): string {
  if (move.isKingsideCastle()) return 'e1h1'
  if (move.isQueensideCastle()) return 'e1a1'
  const turn = (sq: string) => (move.color === 'b' ? sq[0] + (9 - Number(sq[1])) : sq)
  const promotion = move.promotion && move.promotion !== 'n' ? move.promotion : ''
  return turn(move.from) + turn(move.to) + promotion
}

export interface MoveChance {
  move: string
  chance: number
}

// The chance of each legal move (UCI). Temperature 1 is what people play; lower keeps closer to
// the move most of them would choose.
export function moveChances(logits: ArrayLike<number>, fen: string, temperature: number): MoveChance[] {
  const legal = new Chess(fen).moves({ verbose: true }).map((move) => ({
    move: move.from + move.to + (move.promotion ?? ''),
    score: logits[MAIA_MOVES.get(networkMove(move)) as number] / temperature,
  }))
  const top = Math.max(...legal.map((m) => m.score))
  const weights = legal.map((m) => Math.exp(m.score - top))
  const sum = weights.reduce((total, weight) => total + weight, 0)
  return legal.map(({ move }, i) => ({ move, chance: weights[i] / sum }))
}

export function drawMove(chances: readonly MoveChance[], random: () => number): string | null {
  let left = random()
  for (const { move, chance } of chances) if ((left -= chance) < 0) return move
  return chances.length > 0 ? chances[chances.length - 1].move : null
}
