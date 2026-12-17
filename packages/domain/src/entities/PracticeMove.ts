// How a practice judges the student's move against the lesson's tree.
//
// Every child of the current position is a right answer. A child with a continuation of its
// own is followed. A child written without one (a single-move variation) while the book's move
// goes on is an ALTERNATIVE: it keeps the result too (the lesson's checker proves it), but the
// lesson only scripts the book's line, so the practice carries on from the book's move. An
// alternative is a right move for the score: it is never reported as a mistake (see
// PracticeScore).

export interface PracticeNode {
  id: string
  parentId: string | null
  san: string
}

export type PracticeMoveJudgement<T extends PracticeNode> =
  | { kind: 'line'; node: T }
  // `node` is the book's move, where the practice goes on; `played` is the student's move.
  | { kind: 'alternative'; node: T; played: T }
  | { kind: 'miss' }

// The first child is the book's move: ingestion writes the main line before its variations.
export function judgePracticeMove<T extends PracticeNode>(moves: readonly T[], parentId: string | null, san: string): PracticeMoveJudgement<T> {
  const children = moves.filter((m) => m.parentId === parentId)
  const played = children.find((m) => m.san === san)
  if (!played) return { kind: 'miss' }

  const book = children[0]
  const continues = (node: T) => moves.some((m) => m.parentId === node.id)
  if (played === book || continues(played) || !continues(book)) return { kind: 'line', node: played }
  return { kind: 'alternative', node: book, played }
}
