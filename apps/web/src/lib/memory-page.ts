import type { PracticeDetail } from '@chess-openings/domain'
import type { ExerciseMove } from '@/store/GameStore'
import { mainLine } from './lesson-reader'

// The page the student writes from memory: the line in two columns, each of their moves marked by
// what it cost. Pure, so the page at the end of the lesson is the very one written during it.

// ink: it cost nothing. pencil: it took the piece hint. failed: another move was tried, or the move was shown.
export type MoveMark = 'ink' | 'pencil' | 'failed'

export interface PageCell {
  move: ExerciseMove
  // `theirs`: the other side's. `known`: from the start already practised in another lesson.
  state: MoveMark | 'theirs' | 'known'
}

export interface PageRow {
  number: number
  white: PageCell | null
  black: PageCell | null
  // Where the student's next move will be written.
  waiting: 'white' | 'black' | null
  // The line has not got here yet: the row is only ruled.
  ahead: boolean
}

type RunDetail = Pick<PracticeDetail, 'missed' | 'helped'>

// `move`: the student's moves are counted from the start of the line, as in PracticeDetail.
export function moveMark({ missed = [], helped = [] }: RunDetail, move: number): MoveMark {
  if (missed.some((m) => m.move === move) || helped.some((h) => h.move === move && h.help === 'answer')) return 'failed'
  return helped.some((h) => h.move === move) ? 'pencil' : 'ink'
}

// The moves of the line that got away, in its order: the ones the end of the lesson offers to train.
export function failedMoves(moves: ExerciseMove[], detail: RunDetail): ExerciseMove[] {
  return mainLine(moves)
    .filter((move) => !move.isOpponentResponse)
    .filter((_, index) => moveMark(detail, index + 1) === 'failed')
}

const playedBy = (move: ExerciseMove) => (move.fen.split(' ')[1] === 'b' ? 'white' : 'black')

// The number a move is written with. After Black's the counter already belongs to the next one.
export const moveNumber = (move: ExerciseMove) => Number(move.fen.split(' ')[5]) - (playedBy(move) === 'black' ? 1 : 0)

export function memoryRows(
  { line, startNodeId, currentNodeId }: { line: ExerciseMove[]; startNodeId: string | null; currentNodeId: string | null },
  detail: RunDetail,
): PageRow[] {
  const at = line.findIndex((move) => move.id === currentNodeId)
  const known = line.findIndex((move) => move.id === startNodeId)
  const rows: PageRow[] = []
  let mine = 0
  line.forEach((move, index) => {
    const side = playedBy(move)
    const number = moveNumber(move)
    let row = rows[rows.length - 1]
    if (!row || row.number !== number) rows.push((row = { number, white: null, black: null, waiting: null, ahead: index > at + 1 }))
    if (!move.isOpponentResponse) mine += 1
    if (index <= at) row[side] = { move, state: index <= known ? 'known' : move.isOpponentResponse ? 'theirs' : moveMark(detail, mine) }
    else if (index === at + 1 && !move.isOpponentResponse) row.waiting = side
  })
  return rows
}

const slipped = (row: PageRow) => row.white?.state === 'failed' || row.black?.state === 'failed'
const own = (row: PageRow) => [row.white, row.black].some((cell) => cell && cell.state !== 'known')

// The page as it stays at the end of the lesson, in as many rows as the pawn's file has squares: the
// start the student already knew leaves first, then the oldest rows where nothing got away.
export function closingRows(rows: PageRow[], max: number): PageRow[] {
  const kept = rows.filter(own)
  while (kept.length > max) {
    const clean = kept.findIndex((row) => !slipped(row))
    kept.splice(Math.max(clean, 0), 1)
  }
  return kept
}
