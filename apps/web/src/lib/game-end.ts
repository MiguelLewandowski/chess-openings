import { Chess, type PieceSymbol, type Square } from 'chess.js'
import type { Drawing } from './board/drawing'
import { exchange, givesStalemate, mateInOne, pieceToWin } from './game-warnings'
import { sideToMove, type Ply, type SparringColor, type SparringOutcome } from './sparring'
import { MIN_HUNG, VALUE, type KeyMoment } from './sparring-review'

// The end of a game teaches one thing: a move where the student could have done better, and what
// there was to do there. Plain rules over the board find it at once in most games; the engine is
// asked only when they find nothing. The words are in the messages (gameEnd.ts).

export type EndMistake = 'missed-mate' | 'stalemate' | 'allowed-mate' | 'not-finished' | 'lost-piece' | 'missed-capture' | 'missed-fork'

export interface EndLesson {
  // "Redo from this move" goes back to plies[index].
  index: number
  moveNumber: number
  kind: EndMistake
  piece: PieceSymbol | null
}

type Result = SparringOutcome['result']

// A whole piece: what is told of a won game, and what counts as being ahead. A game that was not
// won also learns from a rook given for a bishop (MIN_HUNG).
const PIECE = 3
// Ahead by a queen with the game over and no mate: the student did not know how to finish.
const FAR_AHEAD = 9
// A game this lost before the last move, or that only a rook more would have kept, was not lost by it.
const FAR_BEHIND = -5
// A won game that went on this many half-moves past a mate is worth telling about it.
const LONG_WAY = 10
// Half-moves with no capture and no pawn move from which there is no time left to give a mate.
const LATE_CLOCK = 40

// One order for the rules and for the engine: what the game itself turned on comes first, then
// material, the most valuable first.
const ORDER: Record<EndMistake, number> = { 'missed-mate': 1, stalemate: 2, 'allowed-mate': 3, 'not-finished': 4, 'lost-piece': 5, 'missed-capture': 5, 'missed-fork': 6 }
const TOO_LATE = 7

interface Found extends EndLesson {
  // Where the free piece stands.
  on?: Square
  order: number
  worth: number
}

const moveNumberOf = (fen: string) => Number(fen.split(' ')[5]) || 1
const halfmoveClock = (fen: string) => Number(fen.split(' ')[4]) || 0

function lead(fen: string, player: SparringColor): number {
  let sum = 0
  for (const piece of new Chess(fen).board().flat()) {
    if (piece && piece.type !== 'k') sum += piece.color === player[0] ? VALUE[piece.type] : -VALUE[piece.type]
  }
  return sum
}

const takenBy = (plies: readonly Ply[], at: number): PieceSymbol | null => {
  const uci = plies[at]?.uci
  if (!uci) return null
  const before = new Chess(plies[at - 1].fen)
  // A pawn that changes file to an empty square takes in passing.
  return before.get(uci.slice(2, 4) as Square)?.type ?? (before.get(uci.slice(0, 2) as Square)?.type === 'p' && uci[0] !== uci[2] ? 'p' : null)
}

// What the capture that led to plies[at] won, once every piece that takes back has done so.
function won(plies: readonly Ply[], at: number, taken: PieceSymbol): number {
  return VALUE[taken] - exchange(new Chess(plies[at].fen), plies[at].uci!.slice(2, 4) as Square)
}

// Whether some move of the student keeps the other side from mating at once and from winning more
// than this: a lesson only speaks of what could be done.
function couldKeep(fen: string, most: number): boolean {
  const game = new Chess(fen)
  return game.moves().some((san) => {
    if (/=[NBR]/.test(san)) return false
    const { captured } = game.move(san)
    const cost = (pieceToWin(game)?.gain ?? 0) - (captured ? VALUE[captured] : 0)
    const kept = cost <= most && !game.isStalemate() && !mateInOne(game.fen())
    game.undo()
    return kept
  })
}

// Whether the piece can be taken without a mate in answer.
function couldTake(fen: string, square: Square, least: number): boolean {
  const game = new Chess(fen)
  const worth = VALUE[game.get(square)!.type]
  return game.moves({ verbose: true }).some(({ from, to, after }) => {
    if (to !== square || mateInOne(after)) return false
    game.move({ from, to, promotion: 'q' })
    const gain = worth - exchange(game, square)
    game.undo()
    return gain >= least
  })
}

const keepsTheKingMoving = (fen: string): boolean => new Chess(fen).moves({ verbose: true }).some(({ from, to }) => !givesStalemate(fen, from + to))

const inOrder = (found: Found[]): EndLesson[] =>
  found
    .sort((a, b) => a.order - b.order || b.worth - a.worth || a.index - b.index)
    .map(({ index, moveNumber, kind, piece }) => ({ index, moveNumber, kind, piece }))

// Every lesson the board alone shows, the one worth telling first.
export function endLessons(plies: readonly Ply[], player: SparringColor, outcome: { result: Result; reason: SparringOutcome['reason'] }): EndLesson[] {
  const own = plies.slice(0, -1).flatMap((ply, index) => (sideToMove(ply.fen) === player ? [index] : []))
  const last = own.at(-1)
  if (last === undefined) return []
  const found: Found[] = []
  const add = (index: number, kind: EndMistake, { piece = null, worth = 0, order = ORDER[kind] }: { piece?: PieceSymbol | null; worth?: number; order?: number } = {}) =>
    found.push({ index, moveNumber: moveNumberOf(plies[index].fen), kind, piece, worth, order })
  const isWin = outcome.result === 'win'
  const least = isWin ? PIECE : MIN_HUNG

  const mates = own.filter((index) => !new Chess(plies[index + 1].fen).isCheckmate() && mateInOne(plies[index].fen))
  if (mates.length > 0 && (!isWin || last - mates[0] >= LONG_WAY)) add(mates[0], 'missed-mate')

  const ahead = lead(plies[last].fen, player)
  if (outcome.reason === 'stalemate' && last === plies.length - 2 && ahead >= PIECE && keepsTheKingMoving(plies[last].fen)) add(last, 'stalemate')

  const mated = outcome.result === 'loss' && outcome.reason === 'checkmate'
  if (mated && couldKeep(plies[last].fen, Infinity)) {
    const inTheGame = ahead > FAR_BEHIND && couldKeep(plies[last].fen, VALUE.r - 1)
    add(last, 'allowed-mate', inTheGame ? {} : { order: TOO_LATE })
  }

  // Out of moves in the first game, the page already asks for another go from the same position.
  if (!isWin && !mated && outcome.reason !== 'move-limit' && lead(plies[plies.length - 1].fen, player) >= FAR_AHEAD) {
    const from = own.filter((index) => halfmoveClock(plies[index].fen) < LATE_CLOCK && lead(plies[index].fen, player) >= FAR_AHEAD).at(-1)
    if (from !== undefined) add(from, 'not-finished')
  }

  const lost: Found[] = []
  const left: Found[] = []
  for (const index of own) {
    const paid = takenBy(plies, index + 1)
    const reply = takenBy(plies, index + 2)
    const moveNumber = moveNumberOf(plies[index].fen)
    if (reply) {
      const loss = won(plies, index + 2, reply) - (paid ? VALUE[paid] : 0)
      if (loss >= least) lost.push({ index, moveNumber, kind: 'lost-piece', piece: reply, worth: loss, order: ORDER['lost-piece'] })
    }
    if (mates.includes(index) || (index === last && isWin && outcome.reason === 'checkmate')) continue
    const free = pieceToWin(new Chess(plies[index].fen))
    if (free && free.gain >= least && (!paid || won(plies, index + 1, paid) < least)) {
      left.push({ index, moveNumber, kind: 'missed-capture', piece: free.piece, worth: free.gain, on: free.square, order: ORDER['missed-capture'] })
    }
  }
  const byWorth = (a: Found, b: Found) => b.worth - a.worth || a.index - b.index
  // One lesson for each move: the next one takes the student somewhere else in the game.
  const isNew = ({ index }: Found) => !found.some((one) => one.index === index)
  const given = lost.sort(byWorth).find((one) => isNew(one) && couldKeep(plies[one.index].fen, one.worth - MIN_HUNG))
  const refused = left.sort(byWorth).find((one) => isNew(one) && one.index !== given?.index && couldTake(plies[one.index].fen, one.on!, least))
  return inOrder([...found, ...(given ? [given] : []), ...(refused ? [refused] : [])])
}

// Winning chances lost (0–100) from which a move weighs in the game. Below it the engine has
// nothing to teach a beginner.
const HEAVY_DROP = 15

// What the engine found where the rules found nothing: only what has a name.
export function engineLessons(moments: readonly KeyMoment[]): EndLesson[] {
  return inOrder(
    moments.flatMap(({ index, moveNumber, drop, mistake }): Found[] => {
      if (drop < HEAVY_DROP || mistake.kind === 'inaccuracy') return []
      const kind = mistake.kind === 'hung-piece' ? 'lost-piece' : mistake.kind
      return [{ index, moveNumber, kind, piece: mistake.piece, order: ORDER[kind], worth: drop }]
    }),
  )
}

// The praise of a won game, true to the letter: no move of the student left a piece to be won.
export function keptEveryPiece(plies: readonly Ply[], player: SparringColor): boolean {
  return plies.every((ply, at) => {
    if (at === 0 || sideToMove(ply.fen) === player) return true
    const paid = takenBy(plies, at)
    return (pieceToWin(new Chess(ply.fen))?.gain ?? 0) - (paid ? VALUE[paid] : 0) < MIN_HUNG
  })
}

// The one button of the end: the lesson of a game that was not won, or the way on.
export type WayOn = 'redo' | 'again' | 'next'

// `counts`: whether the game counted for the trail; null while the API has not answered.
// On the ladder the whole game is short and starts again from where it can be won.
export function wayOn({ result, lesson, onTrail, counts, onLadder = false }: { result: Result; lesson: EndLesson | null; onTrail: boolean; counts: boolean | null; onLadder?: boolean }): WayOn {
  if (result !== 'win') return lesson && !onLadder ? 'redo' : 'again'
  return onTrail && counts !== false ? 'next' : 'again'
}

// Why the last position is the last: every piece that gives the mate, with an arrow to the king, or
// a ring on the king left with no move.
export function endDrawings(fen: string, player: SparringColor): Drawing[] {
  const game = new Chess(fen)
  const mated = game.turn()
  const [king] = game.findPiece({ type: 'k', color: mated })
  if (game.isStalemate()) return [{ from: king, ink: 'yellow' }]
  if (!game.isCheckmate()) return []
  const ink = mated === player[0] ? 'red' : 'green'
  return game.attackers(king, mated === 'w' ? 'b' : 'w').map((from) => ({ from, to: king, ink }))
}
