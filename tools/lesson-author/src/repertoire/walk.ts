import { Chess } from 'chess.js'
import { COUNTED_MIN_GAMES, ESSENTIAL_MIN_REACH, LIKELY_CHOICE, LISTED_MIN_REACH, STARTING_FEN, positionKey, type CountedMove } from '@chess-openings/domain'
import { isLine, type Course } from '../course'
import { mainline } from '../pgn/read'

// Which positions are worth counting for a band: the ones the student of a course gets to, and the
// ones somebody without any course may get to by playing what people usually play.

export interface CountedPosition {
  fen: string
  games: number
  moves: CountedMove[]
}

// What people play in a position. It throws when the service does not answer: a hole in the table
// would read as "nobody gets here".
export type CountPosition = (fen: string) => Promise<{ total: number; moves: { san: string; games: number }[] }>

// One repertoire that gets to a position: what it answers on the way, and in how many of its games.
interface Way {
  chosen: ReadonlyMap<string, string>
  reach: number
}

interface Stop {
  fen: string
  // Best first.
  ways: readonly Way[]
  // Every move of the student's so far comes from the course.
  onBook: boolean
}

// More repertoires than these to one position change nothing about which positions are counted.
const WAYS_KEPT = 16

export async function countPositions(params: {
  color: 'w' | 'b'
  depth: number
  // The course's answer to each position (positionKey → SAN); empty for who has no course.
  book: ReadonlyMap<string, string>
  count: CountPosition
  // What the page offers in a position already evaluated: whoever takes it must not walk off the table.
  offered?: (key: string, position: CountedPosition) => readonly string[]
}): Promise<Map<string, CountedPosition & { studentToMove: boolean }>> {
  const { color, depth, book, count, offered = () => [] } = params
  const found = new Map<string, CountedPosition & { studentToMove: boolean }>()
  let stops = new Map<string, Stop>([[positionKey(STARTING_FEN), { fen: STARTING_FEN, ways: [{ chosen: new Map(), reach: 1 }], onBook: true }]])

  const read = async (key: string, fen: string, studentToMove: boolean) => {
    const known = found.get(key)
    if (known) return known
    const { total, moves } = await count(fen)
    const position = { fen, games: total, moves: moves.map(({ san, games }) => ({ san, games, next: positionKey(fenAfter(fen, san)) })), studentToMove }
    found.set(key, position)
    return position
  }

  const theirMoves = async () => {
    const after = new Map<string, Stop>()
    for (const [key, stop] of stops) {
      const { games, moves } = await read(key, stop.fen, false)
      if (games < COUNTED_MIN_GAMES) continue
      for (const { san, games: played } of moves) meet(after, stop, san, stop.ways.map((way) => ({ ...way, reach: (way.reach * played) / games })), stop.onBook)
    }
    // By any order of moves, so only after all of them are in.
    stops = new Map([...after].filter(([, { ways, onBook }]) => ways[0].reach >= (onBook ? LISTED_MIN_REACH : ESSENTIAL_MIN_REACH)))
  }

  for (let moveNumber = 1; moveNumber <= depth; moveNumber++) {
    if (color === 'b') await theirMoves()
    const after = new Map<string, Stop>()
    for (const [key, stop] of stops) {
      const position = await read(key, stop.fen, true)
      const { games, moves } = position
      const answer = book.get(key)
      const play = (san: string, onBook: boolean) => meet(after, stop, san, stop.ways.map((way) => ({ ...way, chosen: new Map(way.chosen).set(key, san) })), onBook)
      if (answer) play(answer, stop.onBook)
      if ((answer && stop.onBook) || games < COUNTED_MIN_GAMES || stop.ways[0].reach < ESSENTIAL_MIN_REACH) continue
      const choices = offered(key, position)
      for (const { san, games: played } of moves) if (san !== answer && (played / games >= LIKELY_CHOICE || choices.includes(san))) play(san, false)
    }
    stops = after
    if (color === 'w' && moveNumber < depth) await theirMoves()
  }
  return found
}

function meet(stops: Map<string, Stop>, from: Stop, san: string, ways: readonly Way[], onBook: boolean): void {
  const fen = fenAfter(from.fen, san)
  const key = positionKey(fen)
  const known = stops.get(key)
  if (!known) stops.set(key, { fen, ways, onBook })
  else stops.set(key, { fen: known.fen, ways: together(known.ways, ways), onBook: known.onBook || onBook })
}

// Orders of moves of one repertoire add up, as in the app; two choices in the same position are two
// repertoires.
function together(some: readonly Way[], others: readonly Way[]): Way[] {
  const both = some.flatMap((a) =>
    others.filter((b) => [...b.chosen].every(([key, san]) => (a.chosen.get(key) ?? san) === san)).map((b) => ({ chosen: new Map([...a.chosen, ...b.chosen]), reach: a.reach + b.reach })),
  )
  return [...both, ...some, ...others].sort((a, b) => b.reach - a.reach).slice(0, WAYS_KEPT)
}

export function fenAfter(fen: string, san: string): string {
  const chess = new Chess(fen)
  chess.move(san)
  return chess.fen()
}

// One table out of every walk. A position both colours get to (1.e4 is where Black answers and what
// White chose) is the student's in one walk and the opponent's in another: it counts as the
// student's, or nobody evaluates it and the page has no answer to offer there.
export function addWalk<T extends { studentToMove: boolean }>(table: Map<string, T>, id: string, position: T): void {
  table.set(id, { ...position, studentToMove: position.studentToMove || (table.get(id)?.studentToMove ?? false) })
}

// What the lines of a course answer. The first lesson speaks when two differ, as in the app.
export function courseAnswers(course: Course): Map<string, string> {
  const answers = new Map<string, string>()
  for (const lesson of course.lessons) {
    if (!isLine(lesson) || lesson.challenges) continue
    for (const { fenBefore, san, color } of mainline(lesson.chapter)) {
      const key = positionKey(fenBefore)
      if (color === course.student && !answers.has(key)) answers.set(key, san)
    }
  }
  return answers
}
