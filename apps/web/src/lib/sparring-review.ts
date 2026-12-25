import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { whiteShare, type Evaluation } from './eval-bar'
import type { SparringColor } from './sparring'

// The review at the end of a free game: the three moves where the student lost the most, each
// with the better move and the kind of mistake. How much a move lost comes from the engine
// (Lichess's winning-chances curve, so +3 → +6 counts less than 0 → +3); what kind of mistake
// it was comes from plain rules checked on the board, never from a guess.

export type MistakeKind = 'missed-mate' | 'allowed-mate' | 'hung-piece' | 'missed-fork' | 'missed-capture' | 'inaccuracy'

export interface Mistake {
  kind: MistakeKind
  // The piece hung, captured or forked (the most valuable one), for the sentence.
  piece: PieceSymbol | null
}

export interface PositionAnalysis {
  evaluation: Evaluation
  // UCI, from the full-strength engine. Null when the position is already over.
  bestMove: string | null
}

export interface ReviewPly {
  // The position before the move.
  fen: string
  // The move played from it (UCI) and its SAN.
  uci: string
  san: string
}

export interface KeyMoment {
  // Index in the plies of the game: "redo from this move" goes back to plies[index].fen.
  index: number
  moveNumber: number
  played: string
  best: string
  // Winning chances lost, in percentage points (0–100).
  drop: number
  mistake: Mistake
}

// Lichess calls a drop of 0.1 in winning chances (5 points here) an inaccuracy: anything
// smaller is noise of the engine, not a moment worth showing.
export const MIN_DROP = 5
export const KEY_MOMENTS = 3

export const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
// Losing a pawn is not "a hung piece": the rule speaks of a knight's worth or more.
export const MIN_HUNG = 2

function winChance(evaluation: Evaluation, color: SparringColor): number {
  const share = whiteShare(evaluation)
  return color === 'white' ? share : 100 - share
}

const colorOf = (side: SparringColor): Color => (side === 'white' ? 'w' : 'b')
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')

function play(fen: string, uci: string): Chess | null {
  const game = new Chess(fen)
  try {
    game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' })
    return game
  } catch {
    return null
  }
}

export function uciToSan(fen: string, uci: string): string | null {
  const game = new Chess(fen)
  try {
    return game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' }).san
  } catch {
    return null
  }
}

function hasMateInOne(game: Chess): boolean {
  return game.moves().some((san) => san.endsWith('#'))
}

// What a capture wins: the piece taken, less the capturer when the other side can take back.
export function captureGain(move: Move): number {
  if (!move.captured) return 0
  const after = new Chess(move.after)
  return VALUE[move.captured] - (after.attackers(move.to, after.turn()).length > 0 ? VALUE[move.piece] : 0)
}

// What the side to move wins by capturing on each square. Only squares worth at least `MIN_HUNG` are kept.
function hangingSquares(game: Chess): Map<Square, { gain: number; piece: PieceSymbol }> {
  const hanging = new Map<Square, { gain: number; piece: PieceSymbol }>()
  for (const move of game.moves({ verbose: true })) {
    if (!move.captured) continue
    const gain = captureGain(move)
    const known = hanging.get(move.to)
    if (gain >= MIN_HUNG && (!known || gain > known.gain)) hanging.set(move.to, { gain, piece: move.captured })
  }
  return hanging
}

// The same position with the other side to move: what the opponent already threatened before
// the student's move. Empty when the student was in check (the swap would not be a position).
function threatsBefore(fen: string): Map<Square, { gain: number; piece: PieceSymbol }> {
  const fields = fen.split(' ')
  if (new Chess(fen).inCheck()) return new Map()
  try {
    return hangingSquares(new Chess([fields[0], fields[1] === 'w' ? 'b' : 'w', fields[2], '-', fields[4], fields[5]].join(' ')))
  } catch {
    return new Map()
  }
}

// A piece the move left hanging: a square the opponent wins material on now and did not before,
// net of what the move itself captured (a fair trade is not a hung piece). A piece that already
// hung before the move and simply moved to another attacked square is not the move's fault.
function hungByMove(fen: string, afterPlayed: Chess): { gain: number; piece: PieceSymbol } | null {
  const played = afterPlayed.history({ verbose: true }).at(-1)
  if (!played) return null
  const before = threatsBefore(fen)
  const captured = played.captured ? VALUE[played.captured] : 0
  let worst: { gain: number; piece: PieceSymbol } | null = null
  for (const [square, threat] of hangingSquares(afterPlayed)) {
    if (before.has(square)) continue
    if (square === played.to && before.has(played.from)) continue
    const net = threat.gain - captured
    if (net >= MIN_HUNG && (!worst || net > worst.gain)) worst = { gain: net, piece: threat.piece }
  }
  return worst
}

// Two or more enemy pieces worth at least a knight (or the king) attacked at once by the piece
// that just moved, each either undefended or worth more than the attacker.
function forkTargets(game: Chess, square: Square, mover: Color): PieceSymbol[] {
  const attacker = game.get(square)
  if (!attacker) return []
  const targets: PieceSymbol[] = []
  for (const row of game.board()) {
    for (const piece of row) {
      if (!piece || piece.color === mover || VALUE[piece.type] < 3) continue
      if (!game.attackers(piece.square, mover).includes(square)) continue
      const defended = game.attackers(piece.square, other(mover)).length > 0
      if (piece.type === 'k' || !defended || VALUE[piece.type] > VALUE[attacker.type]) targets.push(piece.type)
    }
  }
  return targets.length >= 2 ? targets : []
}

const mostValuable = (pieces: PieceSymbol[]): PieceSymbol | null =>
  pieces.filter((p) => p !== 'k').sort((a, b) => VALUE[b] - VALUE[a])[0] ?? null

// The rules, from the most serious to the mildest; the first that holds names the mistake.
export function classifyMistake(fen: string, played: string, best: string, player: SparringColor): Mistake {
  const mover = colorOf(player)
  const afterPlayed = play(fen, played)
  const afterBest = play(fen, best)
  if (!afterPlayed || !afterBest) return { kind: 'inaccuracy', piece: null }

  if (afterBest.isCheckmate() && !afterPlayed.isCheckmate()) return { kind: 'missed-mate', piece: null }
  if (hasMateInOne(afterPlayed)) return { kind: 'allowed-mate', piece: null }

  const hung = hungByMove(fen, afterPlayed)
  if (hung) return { kind: 'hung-piece', piece: hung.piece }

  const bestMove = afterBest.history({ verbose: true }).at(-1)
  if (bestMove) {
    const forked = forkTargets(afterBest, bestMove.to, mover)
    if (forked.length > 0) return { kind: 'missed-fork', piece: mostValuable(forked) }
    if (bestMove.captured && VALUE[bestMove.captured] >= 3) {
      const defended = afterBest.attackers(bestMove.to, other(mover)).length > 0
      if (!defended || VALUE[bestMove.captured] > VALUE[bestMove.piece]) return { kind: 'missed-capture', piece: bestMove.captured }
    }
  }
  return { kind: 'inaccuracy', piece: null }
}

// Every costly move of the student, in the order played. `analyses[i]` is the analysis of
// plies[i].fen; `final` the one of the position after the last move. Only the student's moves are
// judged, and only where the engine knew a different move.
export function costlyMoves(plies: ReviewPly[], analyses: PositionAnalysis[], final: PositionAnalysis, player: SparringColor): KeyMoment[] {
  const moments: KeyMoment[] = []
  plies.forEach((ply, i) => {
    const turn = new Chess(ply.fen).turn()
    if (turn !== colorOf(player)) return
    const before = analyses[i]
    const after = analyses[i + 1] ?? final
    if (!before?.bestMove || !after || before.bestMove === ply.uci) return
    const drop = winChance(before.evaluation, player) - winChance(after.evaluation, player)
    if (drop < MIN_DROP) return
    const best = uciToSan(ply.fen, before.bestMove)
    if (!best) return
    moments.push({
      index: i,
      moveNumber: Number(ply.fen.split(' ')[5]) || 1,
      played: ply.san,
      best,
      drop: Math.round(drop),
      mistake: classifyMistake(ply.fen, ply.uci, before.bestMove, player),
    })
  })
  return moments
}

export type ExplainedMoment = KeyMoment & { mistake: { kind: Exclude<MistakeKind, 'inaccuracy'> } }

const isExplained = (moment: KeyMoment): moment is ExplainedMoment => moment.mistake.kind !== 'inaccuracy'

// The marks of the review: of the moves a plain rule explains, the ones that cost the most. A move
// that is only "not the best" teaches a beginner nothing.
export function keyMoments(moments: readonly KeyMoment[]): ExplainedMoment[] {
  return moments
    .filter(isExplained)
    .sort((a, b) => b.drop - a.drop || a.index - b.index)
    .slice(0, KEY_MOMENTS)
    .sort((a, b) => a.index - b.index)
}
