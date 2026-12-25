import { Chess, type Move, type PieceSymbol } from 'chess.js'
import type { Drawing } from './board/drawing'
import type { Ply, SparringColor, SparringOutcome } from './sparring'
import { MIN_HUNG, VALUE, captureGain, type KeyMoment, type MistakeKind } from './sparring-review'

// The end of a game teaches one thing: of the moves the review found, the one worth showing first,
// and which button is the way on. The words are in the messages (gameEnd.ts).

// What the sentence says went wrong. A hung piece is "free" only when it was taken and nothing
// could take back; `inaccuracy` has no name a beginner could use, so it is never shown as such.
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

function moveInto(plies: readonly Ply[], at: number): Move | null {
  const uci = plies[at]?.uci
  return uci ? new Chess(plies[at - 1].fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }) : null
}

// The piece the game itself shows the move lost: the reply took it and came out ahead. "Free" when
// nothing could take back.
function lostNext(plies: readonly Ply[], { index }: KeyMoment): { piece: PieceSymbol; free: boolean } | null {
  const own = moveInto(plies, index + 1)
  const reply = moveInto(plies, index + 2)
  if (!reply?.captured || captureGain(reply) - (own?.captured ? VALUE[own.captured] : 0) < MIN_HUNG) return null
  const after = new Chess(reply.after)
  return { piece: reply.captured, free: after.attackers(reply.to, after.turn()).length === 0 }
}

// The mistake in the words of the end. The review calls "inaccuracy" the move that left a piece
// where it was already attacked; when the reply took it, that is what the student has to see.
function namedMistake(plies: readonly Ply[], moment: KeyMoment): { kind: EndMistake; piece: PieceSymbol | null } | null {
  const { kind, piece } = moment.mistake
  if (kind !== 'inaccuracy' && kind !== 'hung-piece') return { kind, piece }
  const lost = lostNext(plies, moment)
  if (kind === 'hung-piece') return { kind: lost?.free && lost.piece === piece ? 'free-piece' : kind, piece }
  return lost && { kind: lost.free ? 'free-piece' : 'hung-piece', piece: lost.piece }
}

export function endMoment(moments: readonly KeyMoment[], plies: readonly Ply[], outcome: SparringOutcome): EndMoment | null {
  const lost = outcome.result === 'loss'
  const lastMove = plies.length - 2
  const told = moments.flatMap((moment): (EndMoment & { drop: number })[] => {
    const { index, moveNumber, drop } = moment
    // The move that left the other side with none: the draw is its doing, whatever else it missed.
    if (outcome.reason === 'stalemate' && index === lastMove) return [{ index, moveNumber, drop, kind: 'stalemate', piece: null, decided: true }]
    const mistake = namedMistake(plies, moment)
    if (!mistake) return []
    const mated = mistake.kind === 'allowed-mate' && outcome.reason === 'checkmate' && index === lastMove - 1
    const heavy = drop >= HEAVY_DROP && (mistake.kind === 'free-piece' || mistake.kind === 'missed-mate')
    return [{ index, moveNumber, drop, ...mistake, decided: lost && (mated || heavy) }]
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
// On the ladder the whole game is short and starts again from where it can be won.
export function wayOn({ result, moment, onTrail, counts, onLadder = false }: { result: Result; moment: EndMoment | null; onTrail: boolean; counts: boolean | null; onLadder?: boolean }): WayOn {
  if (result !== 'win') return moment && !onLadder ? 'redo' : 'again'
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
