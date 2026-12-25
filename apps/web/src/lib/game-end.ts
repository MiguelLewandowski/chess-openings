import { Chess, type PieceSymbol } from 'chess.js'
import type { Drawing } from './board/drawing'
import type { Square } from './board/squares'
import type { Ply, SparringColor, SparringOutcome } from './sparring'
import type { KeyMoment, MistakeKind } from './sparring-review'

// The end of a game teaches one thing: of the moves the review found, the one worth showing first,
// and which button is the way on. The words are in the messages (gameEnd.ts).

// What the sentence says went wrong. A hung piece is "free" only when it was taken and nothing
// could take back; `inaccuracy` has no name a beginner could use, so it is never shown.
export type EndMistake = Exclude<MistakeKind, 'inaccuracy'> | 'free-piece' | 'stalemate'

export interface EndMoment {
  // "Redo from this move" goes back to plies[index].
  index: number
  moveNumber: number
  kind: EndMistake
  piece: PieceSymbol | null
  // The game shows that this move decided it; otherwise it is only worth another look.
  decided: boolean
}

type Result = SparringOutcome['result']

// Winning chances lost (0–100) from which a move weighs in the game: a knight given away in an even
// one costs some 25. Below it, a mistake is told only when there is no heavier one.
const HEAVY_DROP = 15

// A lost game asks why it was lost, the others what was let go.
const LOST: EndMistake[] = ['free-piece', 'hung-piece', 'missed-fork', 'missed-mate', 'missed-capture', 'allowed-mate']
const NOT_LOST: EndMistake[] = ['missed-mate', 'allowed-mate', 'free-piece', 'hung-piece', 'missed-fork', 'missed-capture']

// The piece the move left hanging was taken by the next one, and nothing could take back.
function takenForFree(plies: readonly Ply[], moment: KeyMoment): boolean {
  const reply = plies[moment.index + 2]
  if (moment.mistake.kind !== 'hung-piece' || !reply?.uci) return false
  const to = reply.uci.slice(2, 4) as Square
  const taken = new Chess(plies[moment.index + 1].fen).get(to)
  const after = new Chess(reply.fen)
  return taken?.type === moment.mistake.piece && after.attackers(to, after.turn()).length === 0
}

export function endMoment(moments: readonly KeyMoment[], plies: readonly Ply[], outcome: SparringOutcome): EndMoment | null {
  const lost = outcome.result === 'loss'
  const lastMove = plies.length - 2
  const told = moments.flatMap((moment): (EndMoment & { drop: number })[] => {
    const { index, moveNumber, drop, mistake } = moment
    // The move that left the other side with none: the draw is its doing, whatever else it missed.
    if (outcome.reason === 'stalemate' && index === lastMove) return [{ index, moveNumber, drop, kind: 'stalemate', piece: null, decided: true }]
    if (mistake.kind === 'inaccuracy') return []
    const free = takenForFree(plies, moment)
    const mated = mistake.kind === 'allowed-mate' && outcome.reason === 'checkmate' && index === lastMove - 1
    return [{ index, moveNumber, drop, kind: free ? 'free-piece' : mistake.kind, piece: mistake.piece, decided: lost && (mated || (drop >= HEAVY_DROP && (free || mistake.kind === 'missed-mate'))) }]
  })
  const order = lost ? LOST : NOT_LOST
  // What ended the game comes first, then what weighed in it, by kind; among equals, the move that
  // cost the most.
  const rank = ({ kind, decided, drop }: (typeof told)[number]) => {
    if (kind === 'stalemate' || (kind === 'allowed-mate' && decided)) return -1
    return order.indexOf(kind) + (drop >= HEAVY_DROP ? 0 : order.length)
  }
  const [first] = told.sort((a, b) => rank(a) - rank(b) || b.drop - a.drop)
  if (!first) return null
  const { index, moveNumber, kind, piece, decided } = first
  return { index, moveNumber, kind, piece, decided }
}

// The one button of the end: the lesson of a game that was not won, or the way on.
export type WayOn = 'redo' | 'again' | 'next'

// `counts`: whether the game counted for the trail; null while the API has not answered.
export function wayOn({ result, moment, onTrail, counts }: { result: Result; moment: EndMoment | null; onTrail: boolean; counts: boolean | null }): WayOn {
  if (result !== 'win') return moment ? 'redo' : 'again'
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
