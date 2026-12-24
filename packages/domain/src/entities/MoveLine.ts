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

// Formats SAN moves in standard notation ("1.c4 e5 2.Nc3"), numbering from the side to move
// and move number of the starting FEN, so lines that begin mid-game read correctly.
export function formatMoveList(sans: string[], startFen: string | null): string {
  const [, turn = 'w', , , , fullmove = '1'] = (startFen ?? '').split(' ')
  let moveNumber = Number.parseInt(fullmove, 10) || 1
  let whiteToMove = turn !== 'b'

  const parts: string[] = []
  sans.forEach((san, index) => {
    if (whiteToMove) parts.push(`${moveNumber}.${san}`)
    else parts.push(index === 0 ? `${moveNumber}...${san}` : san)

    if (!whiteToMove) moveNumber += 1
    whiteToMove = !whiteToMove
  })
  return parts.join(' ')
}

// The move list on an opening card ("1.e4 e5 2.Nf3"): the first plies of its first practice
// line. Empty for a tutorial, whose lessons start from teaching positions (a lone rook, a
// king race), so their moves are drills and do not name an opening.
export function openingFirstMoves(
  opening: { isTutorial: boolean; practice: { initialFen: string | null; moves: LineNode[] } | undefined },
  plies: number,
): string {
  const { isTutorial, practice } = opening
  if (isTutorial || !practice) return ''
  return formatMoveList(mainLine(practice.moves).slice(0, plies).map((m) => m.san), practice.initialFen)
}
