import { PAWN_HOME, isQueen, type LessonPawn, type Notebook } from '@chess-openings/domain'

// What the profile's first page tells: what is known by heart, and which pawn becomes a queen next.

export interface NotebookCount {
  queens: number
  onTheWay: number
}

export function countNotebooks(notebooks: readonly Pick<Notebook, 'count'>[]): NotebookCount {
  return notebooks.reduce((sum, { count }) => ({ queens: sum.queens + count.queens, onTheWay: sum.onTheWay + count.onTheWay }), { queens: 0, onTheWay: 0 })
}

// The notebook with most queens first, then the one with most pawns on the way.
export function byProgress(notebooks: readonly Notebook[]): Notebook[] {
  return [...notebooks].sort((a, b) => b.count.queens - a.count.queens || b.count.onTheWay - a.count.onTheWay)
}

export interface NextQueen {
  notebook: Notebook
  pawn: LessonPawn
}

// The pawn with fewest squares to go; between two, the one whose line comes back first.
export function nextQueen(notebooks: readonly Notebook[]): NextQueen | null {
  const walking = notebooks.flatMap((notebook) =>
    notebook.pawns.filter((pawn) => pawn.rank !== PAWN_HOME && !isQueen(pawn.rank)).map((pawn) => ({ notebook, pawn })),
  )
  const back = ({ pawn }: NextQueen) => (pawn.nextReview ? Date.parse(pawn.nextReview) : Infinity)
  return walking.sort((a, b) => b.pawn.rank - a.pawn.rank || back(a) - back(b))[0] ?? null
}
