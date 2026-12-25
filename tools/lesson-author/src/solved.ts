import { positionKey, type MoveAlternatives, type PopularMistake } from '@chess-openings/domain'
import { Chess } from 'chess.js'
import { sanToPt, sideToMove } from './chess/notation'
import type { Color } from './chess/types'
import { damageOf, disobeys, hanging, MATE_MISSED, named, temptation, winsMaterial, worthOf, type Ask } from './reasons'
import type { Outcome, Tablebase, TablebaseMove, TablebaseResult } from './sources/tablebase'

// What the other moves of a solved position (up to 7 pieces) are worth against the course's. The
// tablebase knows the result of every one of them, so nothing here is an opinion:
//   - the same result, about as fast: it also serves;
//   - still a win, but much slower: a slip, and the reason never says it loses;
//   - another result: a mistake, with the line that proves it.
// How often people play them is unknown, so every share is 0.

// How many moves later than the course's a mate may come and still serve.
const ALSO_MAX_EXTRA_MOVES = 2
const MAX_MISTAKES = 6
const MAX_PLIES = 6
// A win that slips into a draw and shows no capture, check or promotion by then will not show one soon.
const QUIET_DRAW_PLIES = 3
// The scale of measure.ts: a won position is worth 10 pawns.
const VALUE: Record<Outcome, number> = { win: 10, draw: 0, loss: -10 }

export interface SolvedAnswer {
  alternatives: MoveAlternatives
  // Moves that keep more than the course's own does. Only right in a bad move shown on purpose.
  better: string[]
}

export interface Situation {
  ask?: Ask | null
  // What the course itself plays here in another lesson: slower or not, it cannot be a mistake.
  taught?: Iterable<string>
  // False in a demonstration: only the moves that also serve matter there, and each mistake costs a
  // request per move of its line.
  graded?: boolean
}

// Null when the tablebase does not know the position or the move.
export async function solvedAnswer(fen: string, san: string, tablebase: Tablebase, { ask = null, taught = [], graded = true }: Situation = {}): Promise<SolvedAnswer | null> {
  const played = new Set(taught)
  const result = await probe(tablebase, fen)
  const book = result?.moves.find((m) => m.san === san)
  if (!result || !book?.outcome) return null

  const others = result.moves.filter((m): m is TablebaseMove & { outcome: Outcome } => m !== book && m.outcome !== null)
  const gainOf = (m: { outcome: Outcome }) => VALUE[m.outcome] - VALUE[book.outcome!]
  const mateNow = mateIn(book) === 0
  // What was asked, done another way.
  const obeys = (m: TablebaseMove) => ask !== null && !mateNow && ask.obeys(m.san)
  const asked = others.filter((m) => ask?.any && obeys(m))
  // In a lost position nothing serves: only what resists as long is as good.
  const same = others.filter((m) => !asked.includes(m) && gainOf(m) === 0 && !(book.outcome === 'loss' && losesSooner(book, m)))
  const refusalOf = (m: TablebaseMove) => (obeys(m) ? null : ((played.has(m.san) ? null : slownessOf(fen, book, m)) ?? (ask && !ask.obeys(m.san) ? { why: disobeys(ask) } : null)))
  const slower = new Map(same.map((m) => [m.san, refusalOf(m)]))
  const serves = (m: TablebaseMove) => slower.get(m.san) === null

  const better = others.filter((m) => !asked.includes(m) && gainOf(m) > 0).map((m) => m.san)
  const also = [...better, ...asked.map((m) => m.san), ...same.filter(serves).map((m) => m.san)].map((other) => ({ san: other, share: 0 }))
  if (!graded) return { alternatives: { also, miss: [] }, better }

  const slip: PopularMistake[] = []
  for (const move of same.filter((m) => !serves(m))) {
    const { line, why } = slower.get(move.san)!
    slip.push({ san: move.san, share: 0, loss: 0, line: line ?? (await refutation(fen, move.san, tablebase, 1)), why })
  }
  const miss: PopularMistake[] = []
  const worse = others.filter((m) => !asked.includes(m) && gainOf(m) < 0).sort((a, b) => temptation(fen, b.san, san) - temptation(fen, a.san, san))
  for (const move of worse.slice(0, MAX_MISTAKES)) {
    const line = await refutation(fen, move.san, tablebase, MAX_PLIES)
    miss.push({ san: move.san, share: 0, loss: -gainOf(move), line, why: damageOf(fen, move.san, line) ?? resultLost(line, book.outcome, move.outcome) })
  }

  return { alternatives: { also, miss, ...(slip.length > 0 ? { slip } : {}) }, better }
}

// The move counters do not change the answer; without them every move order asks once.
const probe = (tablebase: Tablebase, fen: string): Promise<TablebaseResult | null> => tablebase.probe(`${positionKey(fen)} 0 1`)

// Null when `other` serves as well as the course's move; otherwise why it does not.
function slownessOf(fen: string, book: TablebaseMove, other: TablebaseMove): { why: string; line?: string[] } | null {
  if (book.outcome !== 'win') return null
  const [mateOfBook, mateOfOther] = [mateIn(book), mateIn(other)]
  if (mateOfBook === 0) return mateOfOther === 0 ? null : { why: MATE_MISSED }
  if (mateOfBook === null || mateOfOther === null) {
    // Too many pieces to count the moves to mate. All that can be said against a winning move is
    // that it gives something away.
    const given = hanging(fen, other.san)
    return given && !hanging(fen, book.san) ? { why: `Ainda ganha, mas entrega ${named(given.captured!)} de graça.`, line: [given.san] } : null
  }
  const extra = (mateOfOther - mateOfBook) / 2
  if (extra <= ALSO_MAX_EXTRA_MOVES) return null
  const given = hanging(fen, other.san)
  const what = given ? `entrega ${named(given.captured!)}` : loosensKing(fen, book.san, other.san) ? 'solta o rei' : 'demora'
  return { why: `Ainda ganha, mas ${what}: são ${extra} lances a mais até o mate.` }
}

function losesSooner(book: TablebaseMove, other: TablebaseMove): boolean {
  const [mateOfBook, mateOfOther] = [mateIn(book), mateIn(other)]
  return mateOfBook !== null && mateOfOther !== null && (mateOfBook - mateOfOther) / 2 > ALSO_MAX_EXTRA_MOVES
}

const mateIn = (move: TablebaseMove): number | null => (move.san.endsWith('#') ? 0 : move.mate)

// --- The line that proves it ---------------------------------------------------------------

// Best play by both sides after the move, starting with the reply, up to the moment the damage shows.
async function refutation(fen: string, san: string, tablebase: Tablebase, maxPlies: number): Promise<string[]> {
  const chess = new Chess(fen)
  chess.move(san)
  const line: string[] = []
  while (line.length < maxPlies && !chess.isGameOver()) {
    const result = await probe(tablebase, chess.fen())
    if (!result || result.moves.length === 0) break
    if (result.outcome === 'draw' && line.length >= QUIET_DRAW_PLIES && !line.some(isForcing)) break
    const move = chess.move(bestMove(chess.fen(), result).san)
    line.push(move.san)
    if (line.length >= 2 && winsMaterial(move)) break
  }
  const lastForcing = line.map(isForcing).lastIndexOf(true)
  return lastForcing < 0 ? line : line.slice(0, Math.max(2, lastForcing + 1))
}

const isForcing = (san: string): boolean => /[x+#=]/.test(san)

function bestMove(fen: string, { moves }: TablebaseResult): TablebaseMove {
  const top = Math.max(...moves.map((m) => (m.outcome ? VALUE[m.outcome] : -Infinity)))
  const best = moves.filter((m) => m.outcome && VALUE[m.outcome] === top)
  if (best.length === 0) return moves[0]
  // In a draw every move that holds is as good: a person takes what is free and gives nothing away.
  const gain = (m: TablebaseMove) => captureGain(fen, m.san) - worthOf(hanging(fen, m.san)?.captured)
  const distance = (m: TablebaseMove) => mateIn(m) ?? m.distance ?? 0
  if (top > 0) return best.reduce((a, b) => (distance(b) < distance(a) ? b : a))
  if (top < 0 && best.every((m) => mateIn(m) !== null)) return best.reduce((a, b) => (distance(b) > distance(a) ? b : a))
  return best.reduce((a, b) => (gain(b) > gain(a) ? b : a))
}

const captureGain = (fen: string, san: string): number => {
  const move = new Chess(fen).move(san)
  return worthOf(move.captured) + worthOf(move.promotion)
}

function resultLost(line: string[], from: Outcome, to: Outcome): string {
  if (line.length === 0) return to === 'draw' ? 'A partida acaba empatada.' : 'A partida acaba perdida.'
  const reply = sanToPt(line[0])
  if (to === 'loss') return `Depois de ${reply}, a partida está perdida.`
  return from === 'win' ? `Deixa a vitória escapar: depois de ${reply}, é empate.` : `Depois de ${reply}, é empate.`
}

// Whether the bare king the course is hunting gets clearly more room than after the course's move.
function loosensKing(fen: string, book: string, other: string): boolean {
  const enemy: Color = sideToMove(fen) === 'w' ? 'b' : 'w'
  const pieces = new Chess(fen).board().flat().filter((p) => p !== null)
  if (pieces.some((p) => p.type === 'p' || (p.color === enemy && p.type !== 'k'))) return false
  return roomOf(fen, other, enemy) >= roomOf(fen, book, enemy) + 4
}

function roomOf(fen: string, san: string, color: Color): number {
  const chess = new Chess(fen)
  chess.move(san)
  const hunter: Color = color === 'w' ? 'b' : 'w'
  const [start] = chess.findPiece({ type: 'k', color })
  const seen = new Set([start])
  for (const square of seen) {
    for (const file of [-1, 0, 1]) {
      for (const rank of [-1, 0, 1]) {
        const next = `${String.fromCharCode(square.charCodeAt(0) + file)}${Number(square[1]) + rank}`
        if (!/^[a-h][1-8]$/.test(next) || seen.has(next as typeof start)) continue
        if (!chess.isAttacked(next as typeof start, hunter)) seen.add(next as typeof start)
      }
    }
  }
  return seen.size
}
