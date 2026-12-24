import { popularMistakes, type AlsoGoodMove, type MoveAlternatives, type PopularMistake } from './MoveAlternatives'

// How a practice judges the student's move against the lesson's tree.
//
// Every child of the current position is a right answer. A child with a continuation of its
// own is followed. A child written without one (a single-move variation) while the book's move
// goes on is an ALTERNATIVE: it keeps the result too (the lesson's checker proves it), but the
// lesson only scripts the book's line, so the practice carries on from the book's move. An
// alternative is a right move for the score: it is never reported as a mistake (see
// PracticeScore).
//
// In an opening most positions have several good moves, and the course teaches one of them. The
// others are listed on the book's move (MoveAlternatives): playing one is not a mistake either,
// but the student stays in the position and is asked for the book's move, or the line would
// never be learned.

export interface PracticeNode {
  id: string
  parentId: string | null
  san: string
  // Only on the student's moves, and only when the course measured the position.
  alternatives?: MoveAlternatives | null
}

export type PracticeMoveJudgement<T extends PracticeNode> =
  | { kind: 'line'; node: T }
  // `node` is the book's move, where the practice goes on; `played` is the student's move.
  | { kind: 'alternative'; node: T; played: T }
  // As good as the book's move, `node`, which is still to be played.
  | { kind: 'also'; node: T; played: AlsoGoodMove }
  // `known` when it is one of the popular mistakes the course can explain.
  | { kind: 'miss'; known?: PopularMistake }

// The first child is the book's move: ingestion writes the main line before its variations.
export function judgePracticeMove<T extends PracticeNode>(moves: readonly T[], parentId: string | null, san: string): PracticeMoveJudgement<T> {
  const children = moves.filter((m) => m.parentId === parentId)
  const played = children.find((m) => m.san === san)
  const book = children[0]
  if (!played) return judgeOffTheTree(book, san)

  const continues = (node: T) => moves.some((m) => m.parentId === node.id)
  if (played === book || continues(played) || !continues(book)) return { kind: 'line', node: played }
  return { kind: 'alternative', node: book, played }
}

function judgeOffTheTree<T extends PracticeNode>(book: T | undefined, san: string): PracticeMoveJudgement<T> {
  const also = book?.alternatives?.also.find((m) => m.san === san)
  if (book && also) return { kind: 'also', node: book, played: also }
  const known = book?.alternatives ? popularMistakes(book.alternatives).find((m) => m.san === san) : undefined
  return known ? { kind: 'miss', known } : { kind: 'miss' }
}
