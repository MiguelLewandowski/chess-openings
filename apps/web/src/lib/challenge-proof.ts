import { Chess, type Move, type Square } from 'chess.js'
import { SAFETY_PIECE_VALUES, type MoveChallenge, type MoveRule, type PositionStatus, type SquareRule, type Verdict } from '@chess-openings/domain'
import type { PieceType } from './fen'

// Why an answer to a challenge is right or wrong, read off the position by the rules of chess:
// the author writes the request and the screen can still explain every answer. What it says of
// each reason is in the messages (challenge.ts).

export interface PieceAt {
  piece: PieceType
  square: Square
}

// The way out of a check: what a mate must not leave.
export type WayOut =
  | { kind: 'king-takes'; piece: PieceType; from: Square; at: Square }
  | { kind: 'flees'; from: Square; to: Square }
  | { kind: 'captured'; by: PieceAt; at: Square }
  | { kind: 'blocked'; by: PieceAt; at: Square }

export type WrongReason =
  | WayOut
  | { kind: 'stalemate' }
  | { kind: 'no-check' }
  | { kind: 'no-capture' }
  | { kind: 'loses'; wins: PieceType; loses: PieceType; by: PieceAt; at: Square }
  | { kind: 'king-stays' }
  | { kind: 'not-between' }
  | { kind: 'elsewhere' }

export type ImpossibleReason =
  | { kind: 'walks'; piece: PieceType }
  | { kind: 'pawn-takes' }
  | { kind: 'pawn-blocked' }
  | { kind: 'in-the-way'; at: Square }
  | { kind: 'own-piece' }
  | { kind: 'attacked' }
  | { kind: 'in-check' }
  | { kind: 'exposes' }

// Why a square is not one of those asked for.
export type SquareReason =
  | { kind: 'square-taken' }
  | { kind: 'square-attacked'; by: PieceAt; at: Square }
  | { kind: 'square-far' }
  | { kind: 'not-reached'; by: PieceAt; at: Square }
  | { kind: 'not-free'; at: Square }
  | { kind: 'not-checker'; at: Square }
  | { kind: 'elsewhere' }

// Why the answer to "is it mate?" is another one.
export type VerdictReason = WayOut | { kind: 'no-way-out' } | { kind: 'checked' } | { kind: 'unchecked' }

// The squares around a king with nowhere to go, and what shuts each one: a piece of the other
// side that attacks it, or a piece of its own standing there.
export interface ShutSquare {
  square: Square
  by: PieceAt | 'own'
}

const at = (chess: Chess, square: Square): PieceAt => ({ piece: chess.get(square)!.type, square })
const other = (color: 'w' | 'b') => (color === 'w' ? 'b' : 'w')
const kingOf = (chess: Chess, color: 'w' | 'b'): Square | undefined => chess.findPiece({ type: 'k', color })[0]

export function positionStatus(fen: string): PositionStatus {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) return 'mate'
  if (chess.isStalemate()) return 'stalemate'
  return chess.inCheck() ? 'check' : 'quiet'
}

// The move the hand made, null when the rules do not allow it. A pawn that arrives becomes a
// queen, unless the answer asks for another piece.
export function moveByHand(fen: string, from: string, to: string, accept: readonly string[] = []): Move | null {
  const options = new Chess(fen).moves({ verbose: true }).filter((move) => move.from === from && move.to === to)
  return options.find((move) => accept.includes(move.san)) ?? options.find((move) => !move.promotion || move.promotion === 'q') ?? null
}

// How the side to move gets out of the check it is in; null when it is mate, or no check.
export function wayOut(fen: string): WayOut | null {
  const chess = new Chess(fen)
  if (!chess.inCheck()) return null
  const moves = chess.moves({ verbose: true })
  // A king that takes the piece giving check says the most: nobody guards it. Then the king running
  // away, which is what the student sees first; then the piece that takes, then the wall.
  const flights = moves.filter((move) => move.piece === 'k')
  const checkers = chess.attackers(kingOf(chess, chess.turn())!, other(chess.turn()))
  const taken = flights.find((move) => move.captured && checkers.includes(move.to))
  if (taken) return { kind: 'king-takes', piece: taken.captured!, from: taken.from, at: taken.to }
  if (flights[0]) return { kind: 'flees', from: flights[0].from, to: flights[0].to }
  const answer = moves.find((move) => move.captured) ?? moves[0]
  if (!answer) return null
  return { kind: answer.captured ? 'captured' : 'blocked', by: { piece: answer.piece, square: answer.from }, at: answer.to }
}

// Why a move the rules allow is not the answer.
export function wrongReason(rule: MoveRule | null, move: Move): WrongReason {
  const status = positionStatus(move.after)
  if (status === 'stalemate') return { kind: 'stalemate' }
  switch (rule) {
    case 'mate':
      return wayOut(move.after) ?? { kind: 'no-check' }
    case 'check':
      return { kind: 'no-check' }
    case 'capture':
      return { kind: 'no-capture' }
    case 'safe-capture':
      return losing(move) ?? { kind: 'no-capture' }
    case 'flee':
      return { kind: 'king-stays' }
    case 'block':
      return { kind: 'not-between' }
    default:
      return { kind: 'elsewhere' }
  }
}

function losing(move: Move): WrongReason | null {
  const [back] = capturesOn(move.after, move.to)
  if (!move.captured || !back) return null
  return { kind: 'loses', wins: move.captured, loses: move.promotion ?? move.piece, by: { piece: back.piece, square: back.from }, at: move.to }
}

// Why `said` is not what stands on the board.
export function verdictReason(fen: string, said: Verdict): VerdictReason {
  const status = positionStatus(fen)
  if (status === 'stalemate') return { kind: 'unchecked' }
  if (status === 'mate') return { kind: said === 'stalemate' ? 'checked' : 'no-way-out' }
  return said === 'stalemate' ? { kind: 'checked' } : (wayOut(fen) ?? { kind: 'unchecked' })
}

export function squareReason(fen: string, rule: SquareRule | null, square: Square): SquareReason {
  const chess = new Chess(fen)
  if (rule === 'king-flights') {
    const color = chess.turn()
    const king = kingOf(chess, color)
    if (!king || !around(king).includes(square)) return { kind: 'square-far' }
    if (chess.get(square)?.color === color) return { kind: 'square-taken' }
    chess.remove(king)
    const [attacker] = chess.attackers(square, other(color))
    return attacker ? { kind: 'square-attacked', by: at(chess, attacker), at: square } : { kind: 'elsewhere' }
  }
  if (rule === 'hanging') return { kind: 'not-free', at: square }
  if (rule === 'checker') return { kind: 'not-checker', at: square }
  const from = rule?.slice('attacked-by:'.length) as Square | undefined
  return from && chess.get(from) ? { kind: 'not-reached', by: at(chess, from), at: square } : { kind: 'elsewhere' }
}

// What the capture wins, when nothing is lost for it.
export function capturedPiece(move: Move): PieceType | null {
  return move.captured && exchange(move.after, move.to) < SAFETY_PIECE_VALUES[move.captured] ? move.captured : null
}

// What the side to move wins on a square, both sides taking with the cheapest piece and stopping
// when going on would lose. Only moves the rules allow: a pinned piece does not defend.
function exchange(fen: string, square: Square): number {
  const [first] = capturesOn(fen, square)
  return first ? Math.max(0, SAFETY_PIECE_VALUES[first.captured!] - exchange(first.after, square)) : 0
}

// The captures on a square, the cheapest piece first; the king, which must not be lost, last.
function capturesOn(fen: string, square: Square): Move[] {
  const cost = (move: Move) => SAFETY_PIECE_VALUES[move.piece] || Infinity
  return new Chess(fen)
    .moves({ verbose: true })
    .filter((move) => move.to === square && move.captured)
    .sort((a, b) => (cost(a) < cost(b) ? -1 : 1))
}

// Why the king cannot leave: every square around it, by the piece that shuts it. For a mate and
// for a stalemate.
export function shutSquares(fen: string): ShutSquare[] {
  const chess = new Chess(fen)
  const color = chess.turn()
  const king = kingOf(chess, color)
  if (!king) return []
  // Through the king: a rook on its rank also shuts the square behind it.
  chess.remove(king)
  return around(king).flatMap((square): ShutSquare[] => {
    const standing = chess.get(square)
    if (standing?.color === color) return [{ square, by: 'own' }]
    const [attacker] = chess.attackers(square, other(color))
    return attacker ? [{ square, by: at(chess, attacker) }] : []
  })
}

export interface Shutter {
  by: PieceAt | 'own'
  squares: Square[]
}

// The same squares told piece by piece: who shuts the most comes first, the king's own pieces last.
export function shutters(shut: readonly ShutSquare[]): Shutter[] {
  const groups = new Map<string, Shutter>()
  for (const { square, by } of shut) {
    const key = by === 'own' ? 'own' : by.square
    const group = groups.get(key) ?? { by, squares: [] }
    group.squares.push(square)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => Number(a.by === 'own') - Number(b.by === 'own') || b.squares.length - a.squares.length)
}

// Why the piece did not go: the mistake of who is still learning how they walk.
export function impossibleReason(fen: string, from: Square, to: Square): ImpossibleReason | null {
  const chess = new Chess(fen)
  const piece = chess.get(from)
  if (!piece || from === to || moveByHand(fen, from, to)) return null
  const standing = chess.get(to)
  if (standing?.color === piece.color) return { kind: 'own-piece' }

  const files = to.charCodeAt(0) - from.charCodeAt(0)
  const ranks = Number(to[1]) - Number(from[1])
  if (piece.type === 'p') {
    const ahead = ranks * (piece.color === 'w' ? 1 : -1)
    const home = from[1] === (piece.color === 'w' ? '2' : '7')
    if (Math.abs(files) === 1 && ahead === 1 && !standing) return { kind: 'pawn-takes' }
    const straight = files === 0 && (ahead === 1 || (ahead === 2 && home))
    if (!straight && !(Math.abs(files) === 1 && ahead === 1)) return { kind: 'walks', piece: 'p' }
    if (straight && standing) return { kind: 'pawn-blocked' }
  } else if (!reaches(piece.type, files, ranks)) return { kind: 'walks', piece: piece.type }

  const blocker = between(from, files, ranks).find((square) => chess.get(square))
  if (blocker) return { kind: 'in-the-way', at: blocker }
  // The move would be fine but for the king.
  if (piece.type === 'k') return { kind: 'attacked' }
  return { kind: chess.inCheck() ? 'in-check' : 'exposes' }
}

function reaches(piece: PieceType, files: number, ranks: number): boolean {
  const [near, far] = [Math.abs(files), Math.abs(ranks)].sort((a, b) => a - b)
  const straight = near === 0
  const diagonal = near === far
  switch (piece) {
    case 'n':
      return near === 1 && far === 2
    case 'k':
      return far === 1
    case 'r':
      return straight
    case 'b':
      return diagonal
    default:
      return straight || diagonal
  }
}

const squareAt = (file: number, rank: number) => `${String.fromCharCode(97 + file)}${rank + 1}` as Square

// The squares a piece crosses on its way; none for a knight, which jumps.
function between(from: Square, files: number, ranks: number): Square[] {
  const steps = Math.max(Math.abs(files), Math.abs(ranks))
  if (files !== 0 && ranks !== 0 && Math.abs(files) !== Math.abs(ranks)) return []
  const [file, rank] = [from.charCodeAt(0) - 97, Number(from[1]) - 1]
  return Array.from({ length: Math.max(0, steps - 1) }, (_, i) => squareAt(file + Math.sign(files) * (i + 1), rank + Math.sign(ranks) * (i + 1)))
}

// Clockwise from the top, as the light goes around the king.
const AROUND = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]] as const

function around(king: Square): Square[] {
  const [file, rank] = [king.charCodeAt(0) - 97, Number(king[1]) - 1]
  return AROUND.map(([x, y]) => [file + x, rank + y]).filter(([x, y]) => x >= 0 && x < 8 && y >= 0 && y < 8).map(([x, y]) => squareAt(x, y))
}

// The move to show who did not find it: the author's first, or, of those a rule gives, the one that
// loses least. A queen in front of a check is right, and still no example to follow.
export function answerMove({ fen, accept, rule }: Pick<MoveChallenge, 'fen' | 'accept' | 'rule'>): Move | null {
  const right = new Chess(fen).moves({ verbose: true }).filter((move) => accept.includes(move.san))
  if (!rule) return right.find((move) => move.san === accept[0]) ?? null
  const gains = new Map(right.map((move) => [move, (move.captured ? SAFETY_PIECE_VALUES[move.captured] : 0) - exchange(move.after, move.to)]))
  return right.sort((a, b) => gains.get(b)! - gains.get(a)! || accept.indexOf(a.san) - accept.indexOf(b.san))[0] ?? null
}
