import type { BranchReplies } from './CourseSheet'

// Where a free game of each opening course of the house begins, chosen by hand for every branch: the other
// side's reply that opens the branch and the student's answer to it, up to where the lessons of
// the branch part. The opponent is always the one to move, so the first thing the student meets
// is a choice of the other side, as in a real game.
export interface OpeningStarts {
  color: 'white' | 'black'
  // The moves from the initial position, by branch label.
  lines: Readonly<Record<string, readonly string[]>>
}

export interface OpeningStart {
  color: 'white' | 'black'
  line: readonly string[]
}

const CARO_KANN = ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3']
const CARO_KANN_EXCHANGE: OpeningStarts = {
  color: 'white',
  lines: {
    '4...Cc6': [...CARO_KANN, 'Nc6', 'c3'],
    '4...Cf6': [...CARO_KANN, 'Nf6', 'c3'],
    '4...e6': [...CARO_KANN, 'e6', 'Nf3'],
    '4...g6': [...CARO_KANN, 'g6', 'c3'],
  },
}

const BISHOPS_OPENING: OpeningStarts = {
  color: 'white',
  lines: {
    '2...Bc5': ['e4', 'e5', 'Bc4', 'Bc5', 'Nf3'],
    '2...d6': ['e4', 'e5', 'Bc4', 'd6', 'Nf3'],
    '2...Cc6': ['e4', 'e5', 'Bc4', 'Nc6', 'Nf3'],
    '2...Cf6': ['e4', 'e5', 'Bc4', 'Nf6', 'd3'],
  },
}

export const OPENING_STARTS: ReadonlyMap<string, OpeningStarts> = new Map<string, OpeningStarts>([
  ['abertura-do-bispo-equilibrado', BISHOPS_OPENING],
  ['bishops-opening-balanced', BISHOPS_OPENING],
  ['caro-kann-variante-das-trocas-equilibrado', CARO_KANN_EXCHANGE],
  ['caro-kann-exchange-variation-balanced', CARO_KANN_EXCHANGE],
  [
    'defesa-francesa-equilibrado',
    {
      color: 'black',
      lines: {
        '2.d4': ['e4', 'e6', 'd4', 'd5'],
        '2.Cf3': ['e4', 'e6', 'Nf3', 'd5'],
        '2.Bc4': ['e4', 'e6', 'Bc4', 'd5'],
        '2.Cc3': ['e4', 'e6', 'Nc3', 'd5'],
        '2.e5': ['e4', 'e6', 'e5', 'd6'],
      },
    },
  ],
  [
    'sistema-londres',
    {
      color: 'white',
      lines: {
        '1...d5': ['d4', 'd5', 'Bf4'],
        '1...Cf6': ['d4', 'Nf6', 'Bf4'],
        '1...e6': ['d4', 'e6', 'Bf4'],
        '1...e5': ['d4', 'e5', 'dxe5'],
      },
    },
  ],
])

// The branch label of a course whose lessons form a single branch.
const NO_BRANCH = ''

const STUDENT_MOVES = 2

// The same for a course nobody chose the positions for, from the main lines of its lessons (from
// the initial position, in the order of the course): the moves the lines of a branch share, cut
// where the opponent is to move. A branch whose lessons part before the student's second move
// starts there anyway, on its first line.
export function openingStartsFromLessons(
  lessons: readonly { branch: string | null; line: readonly string[] }[],
  color: 'white' | 'black'
): OpeningStarts | null {
  const byBranch = new Map<string, (readonly string[])[]>()
  for (const { branch, line } of lessons) byBranch.set(branch ?? NO_BRANCH, [...(byBranch.get(branch ?? NO_BRANCH) ?? []), line])

  const first = color === 'white' ? 1 : 2
  const least = first + (STUDENT_MOVES - 1) * 2
  const lines: Record<string, readonly string[]> = {}
  for (const [branch, all] of byBranch) {
    const line = all.find((l) => l.length >= least)
    if (!line) continue
    const parting = line.findIndex((san, ply) => all.some((other) => other[ply] !== san))
    // A single lesson parts from nothing: its line would be over before the game began.
    const shared = all.length === 1 ? least : parting < 0 ? line.length : parting
    const cut = shared - ((shared - first) % 2)
    lines[branch] = line.slice(0, Math.max(cut, least))
  }
  return Object.keys(lines).length > 0 ? { color, lines } : null
}

// Draws the branch by how often people play its reply, among the branches the student has already
// studied; with none, among all of them.
export function drawOpeningStart(
  starts: OpeningStarts,
  { studied, replies }: { studied: readonly (string | null)[]; replies: BranchReplies },
  random: () => number
): OpeningStart {
  const all = Object.keys(starts.lines)
  const known = all.filter((branch) => studied.some((label) => (label ?? NO_BRANCH) === branch))
  const pool = known.length > 0 ? known : all
  // A reply nobody measured is a rare one.
  const weights = pool.map((branch) => replies[branch] ?? 1)
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0)
  const drawn = pool.find((_, i) => (left -= weights[i]) < 0) ?? pool[pool.length - 1]
  return { color: starts.color, line: starts.lines[drawn] }
}
