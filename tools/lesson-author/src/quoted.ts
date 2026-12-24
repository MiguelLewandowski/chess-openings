import { Chess } from 'chess.js'
import { moveNumberOf, sanFromPt, sideToMove, type Language } from './chess/notation'

// The numbered lines a comment quotes ("7...Re8 8.Dh5+ g6 9.Dxg6+"), played on the board.

const MOVE = '(?:O-O-O|O-O|[A-Z][a-h]?[1-8]?x?[a-h][1-8](?:=[A-Z])?|[a-h]x[a-h][1-8](?:=[A-Z])?|[a-h][1-8](?:=[A-Z])?)[+#]?'
const NUMBERED = new RegExp(`(\\d+)\\s?(\\.\\.\\.|\\.)\\s?(${MOVE})((?:\\s${MOVE}(?![\\w-]))?)`, 'g')

interface QuotedMove {
  ply: number
  san: string
}

const plyOf = (moveNumber: number, black: boolean) => 2 * moveNumber + (black ? 1 : 0)

function readMoves(text: string, language: Language): QuotedMove[] {
  // Spanish shares every piece letter with Portuguese but the bishop.
  const toEnglish = (san: string) => (language === 'en' ? san : sanFromPt(language === 'es' ? san.replace(/^A/, 'B') : san))
  return [...text.matchAll(NUMBERED)].flatMap(([, number, dots, first, second]) => {
    const black = dots === '...'
    const moves = [{ ply: plyOf(Number(number), black), san: toEnglish(first) }]
    if (second && !black) moves.push({ ply: plyOf(Number(number), true), san: toEnglish(second.trim()) })
    return moves
  })
}

// The quoted lines that cannot be played. A line starts at the position before or after the
// commented move, or goes on from another line of the same comment; one about an earlier
// moment of the game cannot be placed and is left alone.
export function illegalQuotes(text: string, fenBefore: string, fenAfter: string, language: Language): string[] {
  const runs: QuotedMove[][] = []
  for (const move of readMoves(text, language)) {
    const last = runs[runs.length - 1]
    if (last && last[last.length - 1].ply + 1 === move.ply) last.push(move)
    else runs.push([move])
  }

  const next = plyOf(moveNumberOf(fenAfter), sideToMove(fenAfter) === 'b')
  const played: { start: number; from: string; sans: string[] }[] = []
  const illegal: string[] = []
  for (const run of runs) {
    const start = run[0].ply
    const sans = run.map((m) => m.san)
    let line: (typeof played)[number] | null = null
    if (start === next) line = { start, from: fenAfter, sans }
    else if (start === next - 1) line = { start, from: fenBefore, sans }
    else {
      const previous = [...played].reverse().find((p) => p.start < start && p.start + p.sans.length >= start)
      if (previous) line = { ...previous, sans: [...previous.sans.slice(0, start - previous.start), ...sans] }
    }
    if (!line) continue
    const bad = firstIllegal(line.from, line.sans)
    if (bad) illegal.push(bad)
    else played.push(line)
  }
  return illegal
}

function firstIllegal(fen: string, sans: string[]): string | null {
  const chess = new Chess(fen)
  for (const san of sans) {
    try {
      chess.move(san)
    } catch {
      return san
    }
  }
  return null
}
