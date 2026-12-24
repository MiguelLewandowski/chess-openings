import type { PracticeDetail } from '@chess-openings/domain'
import type { ExerciseMove } from '@/store/GameStore'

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

export function memoryRows(
  { line, startNodeId, currentNodeId }: { line: ExerciseMove[]; startNodeId: string | null; currentNodeId: string | null },
  detail: RunDetail,
): PageRow[] {
  const at = line.findIndex((move) => move.id === currentNodeId)
  const known = line.findIndex((move) => move.id === startNodeId)
  const rows: PageRow[] = []
  let mine = 0
  line.forEach((move, index) => {
    const [, toMove, , , , fullmove] = move.fen.split(' ')
    const side = toMove === 'b' ? 'white' : 'black'
    // After Black's move the counter already belongs to the next one.
    const number = side === 'white' ? Number(fullmove) : Number(fullmove) - 1
    let row = rows[rows.length - 1]
    if (!row || row.number !== number) rows.push((row = { number, white: null, black: null, waiting: null, ahead: index > at + 1 }))
    if (!move.isOpponentResponse) mine += 1
    if (index <= at) row[side] = { move, state: index <= known ? 'known' : move.isOpponentResponse ? 'theirs' : moveMark(detail, mine) }
    else if (index === at + 1 && !move.isOpponentResponse) row.waiting = side
  })
  return rows
}
