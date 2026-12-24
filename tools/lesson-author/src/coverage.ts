import { positionKey } from '@chess-openings/domain'
import { Chess } from 'chess.js'
import { formatLine, moveNumberOf, sideToMove } from './chess/notation'
import type { Color, LineNode } from './chess/types'
import { playLine } from './pgn/lines'
import type { ExplorerResult } from './sources/explorer'

// How far a repertoire takes the student in real games. It starts with every game of the
// opening and, at each opponent move, splits them as people of the chosen rating play. A game
// leaves the book where the course has no answer. Positions, not lines: two move orders that
// meet add up.

// An opponent move the course does not answer, in a position where it answers others.
export interface Hole {
  line: string[] // the most common way there, from the opening's last move
  fen: string // after the opponent's move
  reach: number // share of the opening's games
  share: number // of the games in the position before it
}

export interface Coverage {
  // Share of the games still in the book at the student's move N (of the game).
  atMove: Map<number, number>
  // Book answers the student gets to play in an average game.
  movesPerGame: number
  // Share of the games that reach each position the course answers.
  reach: Map<string, number>
  holes: Hole[] // most common first
}

export type GameStats = (fen: string, reach: number) => Promise<ExplorerResult | null>

// Rarer than this the statistics are noise, and every position costs a request.
const CUTOFF = 0.0005

interface Position {
  fen: string
  reach: number
  line: string[]
  best: number // reach of the way in `line`
}

export async function coverageOf(book: ReadonlyMap<string, string>, startFen: string, student: Color, stats: GameStats): Promise<Coverage> {
  const atMove = new Map<number, number>()
  const reach = new Map<string, number>()
  const holes = new Map<string, Hole>()

  let current = new Map<string, Position>()
  let next = new Map<string, Position>()
  const answer = (position: Position): boolean => {
    const key = positionKey(position.fen)
    const san = book.get(key)
    if (!san) return false
    const move = moveNumberOf(position.fen)
    atMove.set(move, (atMove.get(move) ?? 0) + position.reach)
    reach.set(key, (reach.get(key) ?? 0) + position.reach)
    merge(next, play(position, san, position.reach))
    return true
  }

  const start: Position = { fen: startFen, reach: 1, line: [], best: 1 }
  if (sideToMove(startFen) === student) answer(start)
  else next.set(positionKey(startFen), start)

  while (next.size > 0) {
    current = next
    next = new Map()
    for (const position of current.values()) {
      if (position.reach < CUTOFF) continue
      const replies = ((await stats(position.fen, position.reach))?.moves ?? []).filter((m) => m.games > 0)
      const after = replies.map((m) => ({ share: m.share, position: play(position, m.san, position.reach * m.share) }))
      const unanswered = after.filter((r) => !answer(r.position))
      // No reply answered: the line ended here on purpose.
      if (unanswered.length === after.length) continue
      for (const { share, position: hole } of unanswered) {
        const key = positionKey(hole.fen)
        const known = holes.get(key)
        holes.set(key, { line: known?.line ?? hole.line, fen: hole.fen, reach: (known?.reach ?? 0) + hole.reach, share: Math.max(share, known?.share ?? 0) })
      }
    }
  }

  return {
    atMove,
    movesPerGame: [...atMove.values()].reduce((sum, share) => sum + share, 0),
    reach,
    holes: [...holes.values()].sort((a, b) => b.reach - a.reach),
  }
}

function play(from: Position, san: string, reach: number): Position {
  const chess = new Chess(from.fen)
  chess.move(san)
  return { fen: chess.fen(), reach, line: [...from.line, san], best: reach }
}

function merge(positions: Map<string, Position>, position: Position): void {
  const key = positionKey(position.fen)
  const known = positions.get(key)
  if (!known) positions.set(key, position)
  else positions.set(key, { ...(position.best > known.best ? position : known), reach: known.reach + position.reach })
}

// The bands the report compares. The first one has no finer bucket on Lichess.
export const REPORT_BANDS: { label: string; bucket: number }[] = [
  { label: '400–999', bucket: 400 },
  { label: '1000–1199', bucket: 1000 },
  { label: '1200–1399', bucket: 1200 },
  { label: '1400–1599', bucket: 1400 },
  { label: '1600–1799', bucket: 1600 },
]

export const TARGET_BUCKET = 1200

interface Explorer {
  query(fen: string, db: 'amateurs'): Promise<ExplorerResult | null>
}

// Other bands use the target's numbers in positions few games reach: they barely move the
// result, and asking for each of them multiplies the requests by five.
const OWN_BAND_MIN_REACH = 0.005

export function bandStats(band: Explorer, target: Explorer): GameStats {
  return async (fen, reach) => (reach >= OWN_BAND_MIN_REACH ? await band.query(fen, 'amateurs') : null) ?? (await target.query(fen, 'amateurs'))
}

const TABLE_MOVES = [3, 5, 8, 10, 12]

// One row per band: how many students still have an answer at each move, and the book moves per game.
export async function coverageTable(
  book: ReadonlyMap<string, string>,
  startFen: string,
  student: Color,
  statsOf: (bucket: number) => GameStats,
): Promise<{ rows: string[]; target: Coverage }> {
  const rows = [`${'faixa'.padEnd(10)}${TABLE_MOVES.map((m) => `L${m}`.padStart(8)).join('')}  lances por partida`]
  let target: Coverage | null = null
  for (const { label, bucket } of REPORT_BANDS) {
    const coverage = await coverageOf(book, startFen, student, statsOf(bucket))
    if (bucket === TARGET_BUCKET) target = coverage
    rows.push(`${label.padEnd(10)}${TABLE_MOVES.map((m) => percent(coverage.atMove.get(m) ?? 0).padStart(8)).join('')}  ${coverage.movesPerGame.toFixed(2).replace('.', ',')}`)
  }
  return { rows, target: target! }
}

const HOLE_MIN_REACH = 0.01

// The holes a finished course may not have, except the ones left open on purpose.
export const openHoles = (holes: Hole[], waived: ReadonlySet<string>): Hole[] =>
  holes.filter((hole) => hole.reach >= HOLE_MIN_REACH && !waived.has(positionKey(hole.fen)))

export const holeLine = (opening: LineNode[], hole: Hole): string => formatLine(opening[0].fenBefore, [...opening.map((n) => n.san), ...hole.line])

export const percent = (share: number): string => `${(100 * share).toFixed(share > 0 && share < 0.01 ? 2 : 1).replace('.', ',')}%`

// A line of the waivers file: "1.d4 g6: o mesmo esquema serve", moves and reason. Returns the
// positions they lead to.
export function readWaivers(text: string): Set<string> {
  const waived = new Set<string>()
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('//')) continue
    const [moves, reason] = [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim()]
    if (!line.includes(':') || !reason) throw new Error(`dispensa sem motivo: "${line}" (use "1.d4 g6: motivo")`)
    waived.add(positionKey(playLine(moves).fen))
  }
  return waived
}
