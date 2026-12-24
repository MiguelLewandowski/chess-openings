export interface LineNode {
  id: string
  parentId: string | null
  san: string
  fen: string
}

// Follows the tree from the root, always taking the first child by id. Ids are cuids,
// ordered by creation, and ingestion writes the main line before its variations, so the
// first child is the main continuation (the same rule the move lookup endpoint uses).
export function mainLine<T extends Pick<LineNode, 'id' | 'parentId'>>(moves: T[]): T[] {
  const byId = (a: T, b: T) => a.id.localeCompare(b.id)
  const childrenOf = (parentId: string | null) => moves.filter((m) => m.parentId === parentId).sort(byId)

  const line: T[] = []
  let next = childrenOf(null)[0]
  while (next) {
    line.push(next)
    next = childrenOf(next.id)[0]
  }
  return line
}

// How many moves of the line the student plays from memory.
export function studentMoveCount(moves: (Pick<LineNode, 'id' | 'parentId'> & { isOpponentResponse: boolean })[]): number {
  return mainLine(moves).filter((move) => !move.isOpponentResponse).length
}
