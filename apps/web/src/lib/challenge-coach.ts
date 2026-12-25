import { Chess } from 'chess.js'
import { SAFETY_PIECE_VALUES, type PlayChallenge } from '@chess-openings/domain'
import { gameAfterMove, mateNow, rivalReply } from './challenge-game'

// The arrow for who is stuck in a game to a goal: a move that gets closer to it, found without an
// engine. Null when there is no sure advice to give, which is better than a wrong one.

export interface Advice {
  from: string
  to: string
}

// `seen`: the positions the student has already left, not to walk in circles.
export function adviseMove({ goal, rival, limit }: Pick<PlayChallenge, 'goal' | 'rival' | 'limit'>, fen: string, seen: readonly string[]): Advice | null {
  const mate = mateNow(fen)
  if (mate) return mate
  if (goal === 'mate') return adviseMate(fen, seen)
  const moves = new Chess(fen).moves({ verbose: true }).map((move) => {
    const replies = new Chess(move.after).moves({ verbose: true })
    return { move, state: gameAfterMove({ goal, rival, limit }, move, 0), taken: replies.some((reply) => reply.to === move.to && reply.captured) }
  })
  const winning = moves.find(({ state }) => state === 'won')
  if (winning) return winning.move
  const safe = moves.filter(({ state, taken }) => state === 'on' && !taken)
  if (goal === 'promote') return rival === 'defends' ? null : (safe.filter(({ move }) => move.piece === 'p').sort((a, b) => ahead(b.move) - ahead(a.move))[0]?.move ?? null)
  const captures = safe.filter(({ move }) => move.captured).sort((a, b) => SAFETY_PIECE_VALUES[b.move.captured!] - SAFETY_PIECE_VALUES[a.move.captured!])
  if (captures[0]) return captures[0].move
  // Nothing to take yet: a move that will have something, from a rival that does not run away.
  return (rival === 'still' && safe.find(({ move }) => new Chess(rivalReply(move.after, rival, () => 0).fen).moves({ verbose: true }).some((next) => next.captured))?.move) || null
}

const ahead = ({ to, color }: { to: string; color: 'w' | 'b' }) => (color === 'w' ? Number(to[1]) : 9 - Number(to[1]))

// ── Mating a lone king with queens and rooks ──
// Squares are numbers, file + 8 × rank: thousands of positions are looked at for one arrow, and
// chess.js would take seconds.

interface Slider {
  kind: 'q' | 'r'
  at: number
}
interface Hunt {
  king: number
  sliders: Slider[]
  prey: number
}

const file = (square: number) => square & 7
const rank = (square: number) => square >> 3
const distance = (a: number, b: number) => Math.max(Math.abs(file(a) - file(b)), Math.abs(rank(a) - rank(b)))
const numberOf = (square: string) => square.charCodeAt(0) - 97 + 8 * (Number(square[1]) - 1)
const nameOf = (square: number) => `${String.fromCharCode(97 + file(square))}${rank(square) + 1}`

const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const WAYS = { r: STRAIGHT, q: [...STRAIGHT, [1, 1], [1, -1], [-1, 1], [-1, -1]] }

function walk(from: number, [df, dr]: number[], blockers: readonly number[], steps = 8): number[] {
  const path: number[] = []
  for (let f = file(from) + df, r = rank(from) + dr; path.length < steps && f >= 0 && f < 8 && r >= 0 && r < 8; f += df, r += dr) {
    path.push(f + 8 * r)
    if (blockers.includes(f + 8 * r)) break
  }
  return path
}
const NEAR = Array.from({ length: 64 }, (_, square) => WAYS.q.flatMap((way) => walk(square, way, [], 1)))

const MATED = -1e6
const RUINED = 1e6
// Fewer squares than this are as good: from here on what matters is bringing the king.
const SMALL_ROOM = 3

const ownSquares = (hunt: Hunt) => [hunt.king, ...hunt.sliders.map(({ at }) => at)]
const keyOf = (hunt: Hunt) => [...ownSquares(hunt), hunt.prey].join()

function adviseMate(fen: string, seen: readonly string[]): Advice | null {
  const hunt = readHunt(fen)
  if (!hunt) return null
  const left = new Set(seen.flatMap((position) => readHunt(position, true) ?? []).map(keyOf))
  let best: Hunt | null = null
  let bestWorth = Infinity
  for (const next of huntMoves(hunt)) {
    const worth = worthOf(next)
    if (worth >= RUINED || left.has(keyOf(next))) continue
    // Judged by the best that follows, after the reply that spoils it most.
    let worst = -Infinity
    for (const prey of flights(next, covered(next))) {
      let answer = Infinity
      for (const after of huntMoves({ ...next, prey })) answer = Math.min(answer, worthOf(after))
      worst = Math.max(worst, answer)
      if (worst > bestWorth) break
    }
    const total = worst + worth / 1000
    if (total < bestWorth) [best, bestWorth] = [next, total]
  }
  if (!best) return null
  const before = ownSquares(hunt)
  const after = ownSquares(best)
  const moved = before.findIndex((square, i) => square !== after[i])
  return { from: nameOf(before[moved]), to: nameOf(after[moved]) }
}

// Null unless the student has only queens and rooks and the rival a lone king.
function readHunt(fen: string, waiting = false): Hunt | null {
  const chess = new Chess(fen)
  const student = (chess.turn() === 'w') !== waiting ? 'w' : 'b'
  const pieces = chess.board().flat().flatMap((piece) => piece ?? [])
  const own = pieces.filter((piece) => piece.color === student)
  const rivals = pieces.filter((piece) => piece.color !== student)
  const king = own.find((piece) => piece.type === 'k')
  const sliders = own.flatMap(({ type, square }) => (type === 'q' || type === 'r' ? [{ kind: type, at: numberOf(square) }] : []))
  if (!king || rivals.length !== 1 || sliders.length === 0 || sliders.length !== own.length - 1) return null
  return { king: numberOf(king.square), sliders, prey: numberOf(rivals[0].square) }
}

function covered(hunt: Hunt): Uint8Array {
  const squares = new Uint8Array(64)
  const own = ownSquares(hunt)
  for (const square of NEAR[hunt.king]) squares[square] = 1
  // The rival's king does not stop a line: running along it is no way out.
  for (const { kind, at } of hunt.sliders) for (const way of WAYS[kind]) for (const square of walk(at, way, own)) squares[square] = 1
  return squares
}

const flights = (hunt: Hunt, shut: Uint8Array) => NEAR[hunt.prey].filter((square) => !shut[square])

function huntMoves(hunt: Hunt): Hunt[] {
  const own = ownSquares(hunt)
  const moves = NEAR[hunt.king].filter((square) => !own.includes(square) && distance(square, hunt.prey) > 1).map((king) => ({ ...hunt, king }))
  hunt.sliders.forEach(({ kind, at }, i) => {
    for (const way of WAYS[kind]) {
      for (const square of walk(at, way, [...own, hunt.prey])) {
        if (!own.includes(square) && square !== hunt.prey) moves.push({ ...hunt, sliders: hunt.sliders.map((slider, j) => (i === j ? { kind, at: square } : slider)) })
      }
    }
  })
  return moves
}

// How good a position is with the lone king to move, less being better: the squares it can still
// reach, then how close the student's king is, then the pieces out of its reach.
function worthOf(hunt: Hunt): number {
  const shut = covered(hunt)
  const ways = flights(hunt, shut)
  if (ways.length === 0) return shut[hunt.prey] ? MATED : RUINED
  if (ways.some((square) => hunt.sliders.some(({ at }) => at === square))) return RUINED
  const reached = new Uint8Array(64)
  const open = [...ways]
  for (const square of ways) reached[square] = 1
  let room = 0
  for (let square = open.pop(); square !== undefined; square = open.pop()) {
    room++
    for (const next of NEAR[square]) {
      if (reached[next] || shut[next]) continue
      reached[next] = 1
      open.push(next)
    }
  }
  const apart = Math.min(4, ...hunt.sliders.map(({ at }) => distance(at, hunt.prey)))
  return Math.max(room, SMALL_ROOM) * 100 + distance(hunt.king, hunt.prey) * 12 - apart * 4
}
