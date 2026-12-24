import { mainLine, type LineNode } from './MoveLine'
import { walkPath } from './PracticePath'

// Which moves of a finished run slipped, beyond the counts that score it (PracticeAttempt). It is
// only kept: neither the SM-2 grade nor the XP looks at it. Moves are numbered as the student
// plays them: 1 is their first move of the line, the opponent's replies do not count.

// piece: only the piece to move was marked. answer: the whole move was shown.
export type MoveHelp = 'piece' | 'answer'

// What the browser reports. Everything is optional: a page from an older deploy sends nothing.
export interface PracticeDetail {
  // In the order they happened; the same move missed twice comes twice.
  missed?: { move: number; played: string }[]
  helped?: { move: number; help: MoveHelp }[]
  // From the start of the practice to its last move, by the clock on the wall.
  seconds?: number
  // The moves of the lesson the run went through, both sides, in SAN and in order. Without it (an
  // older page) the run was the main line.
  path?: string[]
  // The deviations the student was shown with arrows, each one written like `path`. They may come
  // after the run was recorded, with the same attempt id: they only add up.
  shown?: string[][]
}

// The browser stops listing past this, so a run of random clicks is still accepted.
export const PRACTICE_DETAIL_MAX_MOVES = 50
export const PRACTICE_DETAIL_MAX_SECONDS = 3600
export const PRACTICE_PATH_MAX_MOVES = 100
export const PRACTICE_SHOWN_MAX_PATHS = 20

// A move of the line as it was when it was practised: a later edition of the lesson does not
// change what the student faced.
interface FacedMove {
  move: number
  // The position on the board, with the student to move.
  fen: string
  // The line's move, in SAN.
  expected: string
}

export interface MissedMove extends FacedMove {
  // The student's move, in SAN.
  played: string
}

export interface HelpedMove extends FacedMove {
  help: MoveHelp
}

// How many student moves lead to `nodeId` (null: the start of the line), plus the one to play.
export function studentMoveNumber(moves: readonly (Pick<LineNode, 'id' | 'parentId'> & { isOpponentResponse: boolean })[], nodeId: string | null): number {
  let number = 1
  for (let node = moves.find((m) => m.id === nodeId); node; node = moves.find((m) => m.id === node?.parentId)) {
    if (!node.isOpponentResponse) number += 1
  }
  return number
}

// Puts the position and the line's move beside each reported number. A number the line does not
// have (a page open while the lesson was edited) is dropped, and so is what comes after the path
// leaves the lesson. Null when the browser said nothing.
export function locatePracticeDetail(
  line: { initialFen: string; moves: (LineNode & { isOpponentResponse: boolean })[] },
  { missed, helped, path }: PracticeDetail,
): { missed: MissedMove[] | null; helped: HelpedMove[] | null } {
  const played = path ? walkPath(line.moves, path) : mainLine(line.moves)
  const faced = played.flatMap((node, i) => (node.isOpponentResponse ? [] : [{ fen: i === 0 ? line.initialFen : played[i - 1].fen, expected: node.san }]))
  const at = (move: number): FacedMove[] => (faced[move - 1] ? [{ move, ...faced[move - 1] }] : [])
  return {
    missed: missed ? missed.flatMap(({ move, played: san }) => at(move).map((m) => ({ ...m, played: san }))) : null,
    helped: helped ? helped.flatMap(({ move, help }) => at(move).map((m) => ({ ...m, help }))) : null,
  }
}
