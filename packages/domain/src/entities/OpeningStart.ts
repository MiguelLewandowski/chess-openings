import type { BranchReplies } from './CourseSheet'

// Where a free game of each opening course begins, chosen by hand for every branch: the other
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

export const OPENING_STARTS: ReadonlyMap<string, OpeningStarts> = new Map<string, OpeningStarts>([
  [
    'abertura-do-bispo-equilibrado',
    {
      color: 'white',
      lines: {
        '2...Bc5': ['e4', 'e5', 'Bc4', 'Bc5', 'Nf3'],
        '2...d6': ['e4', 'e5', 'Bc4', 'd6', 'Nf3'],
        '2...Cc6': ['e4', 'e5', 'Bc4', 'Nc6', 'Nf3'],
        '2...Cf6': ['e4', 'e5', 'Bc4', 'Nf6', 'd3'],
      },
    },
  ],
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

export const hasOpeningStart = (slug: string): boolean => OPENING_STARTS.has(slug)

// Draws the branch by how often people play its reply, among the branches the student has already
// studied; with none, among all of them. Null for a course a game does not start from.
export function drawOpeningStart(
  slug: string,
  { studied, replies }: { studied: readonly (string | null)[]; replies: BranchReplies },
  random: () => number
): OpeningStart | null {
  const starts = OPENING_STARTS.get(slug)
  if (!starts) return null
  const all = Object.keys(starts.lines)
  const known = all.filter((branch) => studied.includes(branch))
  const pool = known.length > 0 ? known : all
  // A reply nobody measured is a rare one.
  const weights = pool.map((branch) => replies[branch] ?? 1)
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0)
  const drawn = pool.find((_, i) => (left -= weights[i]) < 0) ?? pool[pool.length - 1]
  return { color: starts.color, line: starts.lines[drawn] }
}
