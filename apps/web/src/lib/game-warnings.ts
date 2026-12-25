import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type { GameWarnings } from '@chess-openings/domain'
import { sideToMove, type Ply, type SparringColor } from './sparring'
import { MIN_HUNG, VALUE } from './sparring-review'

// What the warnings of a game see on the board, by plain rules and at once: a mate in one, a piece
// lost if nothing is done about it, a move that leaves the other king with none. When each one may
// speak is the domain's (GameWarnings).

const other = (color: Color): Color => (color === 'w' ? 'b' : 'w')

// The board of the site only promotes to a queen.
const onTheBoard = (san: string) => !/=[NBR]/.test(san)

export function mateInOne(fen: string): { from: Square; san: string } | null {
  const game = new Chess(fen)
  const san = game.moves().find((move) => move.endsWith('#') && onTheBoard(move))
  return san ? { from: game.move(san).from, san } : null
}

// What the side to move wins on this square, following the whole exchange: each side takes with its
// cheapest piece, and stops when going on would cost more. Never less than 0: nobody has to take.
// `enough` stops the count once this much is certain, even if the taker is taken back.
export function exchange(game: Chess, square: Square, enough = Infinity): number {
  const target = game.get(square)
  if (!target) return 0
  const takers = game
    .attackers(square, game.turn())
    .map((from) => ({ from, worth: VALUE[game.get(from)!.type] }))
    .sort((a, b) => a.worth - b.worth)
  for (const { from, worth } of takers) {
    try {
      game.move({ from, to: square, promotion: 'q' })
    } catch {
      continue // Pinned, or a king that cannot go there.
    }
    const sure = VALUE[target.type] - worth
    const gain = sure >= enough ? sure : VALUE[target.type] - exchange(game, square)
    game.undo()
    return Math.max(0, gain)
  }
  return 0
}

// The same position with the other side to move. Null in check: nobody passes there.
function passed(game: Chess): Chess | null {
  if (game.inCheck()) return null
  const fields = game.fen().split(' ')
  try {
    return new Chess([fields[0], other(game.turn()), fields[2], '-', fields[4], fields[5]].join(' '))
  } catch {
    return null
  }
}

export interface FreePiece {
  square: Square
  piece: Exclude<PieceSymbol, 'p' | 'k'>
  gain: number
}

// The most the side to move wins by taking a piece worth at least this much; a pawn is not said.
export function pieceToWin(game: Chess, lightest = VALUE.n): FreePiece | null {
  let best: FreePiece | null = null
  for (const target of game.board().flat()) {
    if (!target || target.color === game.turn() || target.type === 'p' || target.type === 'k' || VALUE[target.type] < lightest) continue
    const gain = exchange(game, target.square)
    if (gain > (best?.gain ?? 0)) best = { square: target.square, piece: target.type, gain }
  }
  return best
}

export interface PieceInDanger {
  square: Square
  piece: Exclude<PieceSymbol, 'p' | 'k'>
}

// The piece of the side to move that is lost if it does nothing: the one that costs the most. A
// fair trade is not said.
export function pieceInDanger(fen: string, pieces: 'all' | 'heavy' = 'all'): PieceInDanger | null {
  const next = passed(new Chess(fen))
  const worst = next && pieceToWin(next, pieces === 'heavy' ? VALUE.r : undefined)
  return worst && worst.gain >= MIN_HUNG ? { square: worst.square, piece: worst.piece } : null
}

// Of the squares this piece can go to, the ones where it is lost, whatever it took there counted.
// Only the squares the other side reaches once the piece has left are played out: the count has to
// be ready while the piece is being lifted, on a slow phone too.
export function losingSquares(fen: string, from: Square, squares: readonly Square[]): Square[] {
  const game = new Chess(fen)
  const piece = game.get(from)
  if (!piece || piece.type === 'p' || piece.type === 'k') return []
  const enemy = other(piece.color)
  const left = new Chess(fen)
  left.remove(from)
  return squares.filter((to) => {
    if (left.attackers(to, enemy).length === 0) return false
    const taken = game.get(to)
    game.move({ from, to })
    const enough = MIN_HUNG + (taken ? VALUE[taken.type] : 0)
    const lost = exchange(game, to, enough) >= enough
    game.undo()
    return lost
  })
}

export function givesStalemate(fen: string, uci: string): boolean {
  const game = new Chess(fen)
  try {
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' })
  } catch {
    return false
  }
  return game.isStalemate()
}

export type GameWarning = { kind: 'mate'; square: Square; pointed: boolean } | (PieceInDanger & { kind: 'danger'; pointed: boolean })

interface Reading {
  mate: Square | null
  danger: PieceInDanger | null
}

// A position is read once: the count of the game asks for all of them again at every move.
const readings = new Map<string, Reading>()
const MOST_KEPT = 400

function readingOf(fen: string, pieces: 'all' | 'heavy'): Reading {
  const key = `${pieces}:${fen}`
  const kept = readings.get(key)
  if (kept) return kept
  const reading = { mate: mateInOne(fen)?.from ?? null, danger: pieceInDanger(fen, pieces) }
  if (readings.size >= MOST_KEPT) readings.clear()
  readings.set(key, reading)
  return reading
}

// The one sentence of the student's turn, or none: a mate comes before a piece in danger. The game
// so far says whether a mate was already let go and how many times a piece was warned about.
export function warningNow(plies: readonly Ply[], player: SparringColor, allowed: GameWarnings): GameWarning | null {
  const { mate, danger } = allowed
  if (!mate && !danger) return null
  const last = plies.length - 1
  let missed = false
  let said = 0
  for (let i = 0; i <= last; i++) {
    if (sideToMove(plies[i].fen) !== player) continue
    const reading = readingOf(plies[i].fen, danger?.pieces ?? 'all')
    const saysMate = reading.mate !== null && (mate === 'after-miss' ? missed : mate !== null)
    const saysDanger = !saysMate && danger !== null && reading.danger !== null && (danger.most === null || said < danger.most)
    if (i === last) {
      if (saysMate) return { kind: 'mate', square: reading.mate!, pointed: mate === 'piece' }
      return saysDanger ? { kind: 'danger', ...reading.danger!, pointed: danger.pointed } : null
    }
    if (reading.mate) missed = true
    if (saysDanger) said++
  }
  return null
}
