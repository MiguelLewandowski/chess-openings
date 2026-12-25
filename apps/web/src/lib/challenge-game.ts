import { Chess, type Move } from 'chess.js'
import { SAFETY_PIECE_VALUES, type PlayChallenge, type PlayGoal, type PlayRival } from '@chess-openings/domain'

// Playing a position out to a goal, against a rival simple enough to need no engine.

// How a game stands after a move: `on` while there is something to play for.
export type GameState =
  | 'on'
  | 'won'
  // A draw: no moves left and no check.
  | 'stalemate'
  // The king took a piece that stood beside it with nobody to defend it.
  | 'taken'
  // Nothing left to reach the goal with.
  | 'spent'
  | 'mated'
  | 'limit'

const CENTRE = 3.5

export function gameAfterMove({ goal, rival, limit }: Pick<PlayChallenge, 'goal' | 'rival' | 'limit'>, move: Move, moves: number): GameState {
  const chess = new Chess(move.after)
  // Nobody is told that a mate was not what was asked.
  if (chess.isCheckmate() || reached(goal, chess, move)) return 'won'
  if (leavesNoMove(move, goal, rival)) return 'stalemate'
  if (isSpent(goal, chess, move.color)) return 'spent'
  return moves >= limit ? 'limit' : 'on'
}

export function gameAfterReply({ goal }: Pick<PlayChallenge, 'goal'>, { fen, move }: RivalReply, student: 'w' | 'b'): GameState {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) return 'mated'
  if (move?.piece === 'k' && move.captured) return 'taken'
  if (chess.isStalemate()) return 'stalemate'
  return isSpent(goal, chess, student) ? 'spent' : 'on'
}

// The rival is left without a move and without a check. One that only stands there just passes,
// unless the goal is the mate, where this is the mistake to learn from.
export function leavesNoMove(move: Move, goal: PlayGoal, rival: PlayRival): boolean {
  return new Chess(move.after).isStalemate() && (goal === 'mate' || rival !== 'still')
}

export interface RivalReply {
  fen: string
  // Null when it stood still.
  move: Move | null
}

// `random` returns numbers in [0, 1), like Math.random.
export function rivalReply(fen: string, rival: PlayRival, random: () => number): RivalReply {
  const chess = new Chess(fen)
  if (rival === 'still' && !chess.inCheck()) return { fen: passed(fen), move: null }
  const options = chess.moves({ verbose: true })
  const move = pick(rival === 'defends' ? defences(options) : options, random)
  return { fen: move.after, move }
}

// A move that mates now, for the help.
export function mateNow(fen: string): Move | null {
  return new Chess(fen).moves({ verbose: true }).find((move) => move.san.endsWith('#')) ?? null
}

function reached(goal: PlayGoal, chess: Chess, move: Move): boolean {
  if (goal === 'promote') return move.promotion !== undefined
  return goal === 'capture-all' && piecesOf(chess, chess.turn()).every((piece) => piece === 'k')
}

function isSpent(goal: PlayGoal, chess: Chess, student: 'w' | 'b'): boolean {
  const own = piecesOf(chess, student)
  if (goal === 'mate') return chess.isInsufficientMaterial() || own.length === 1
  return goal === 'promote' && !own.includes('p')
}

const piecesOf = (chess: Chess, color: 'w' | 'b') => chess.board().flat().flatMap((piece) => (piece?.color === color ? [piece.type] : []))

// Takes the most valuable piece it can; otherwise the king walks to the centre, where it is
// hardest to mate.
function defences(options: Move[]): Move[] {
  const takes = options.filter((move) => move.captured)
  if (takes.length > 0) return best(takes, (move) => SAFETY_PIECE_VALUES[move.captured!])
  const walks = options.filter((move) => move.piece === 'k')
  return walks.length > 0 ? best(walks, (move) => -fromCentre(move.to)) : options
}

function best(moves: Move[], value: (move: Move) => number): Move[] {
  const top = Math.max(...moves.map(value))
  return moves.filter((move) => value(move) === top)
}

function fromCentre(square: string): number {
  return Math.abs(square.charCodeAt(0) - 97 - CENTRE) + Math.abs(Number(square[1]) - 1 - CENTRE)
}

const pick = <T>(options: T[], random: () => number): T => options[Math.floor(random() * options.length)]

// The same position with the other side to move, as if the rival had said "pass".
function passed(fen: string): string {
  const [board, turn, castling, , , number] = fen.split(' ')
  return [board, turn === 'w' ? 'b' : 'w', castling, '-', '0', turn === 'b' ? Number(number) + 1 : number].join(' ')
}
