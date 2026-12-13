// What the catalog shows of a course on its cover, taken from the lessons themselves: the
// position that defines the opening, the side the student plays and one sentence of what the
// course covers. Nothing here is written by hand, so the cover cannot promise what the
// lessons do not teach.

export interface CoverMove {
  id: string
  san: string
  fen: string
  parentId: string | null
  isOpponentResponse: boolean
}

export interface CoverLine {
  initialFen: string
  moves: CoverMove[]
}

export type PlayerColor = 'white' | 'black'

export interface CourseCover {
  // The board on the cover: the position right before the opponent's choices split the course
  // into branches (after 1.e4 e6 for the French).
  fen: string
  // The moves that lead there, numbered: "1.e4 e6".
  moves: string
  player: PlayerColor
}

export const sideLabel = (player: PlayerColor): string => (player === 'white' ? 'de brancas' : 'de pretas')

const sideOf = (fen: string): PlayerColor => (fen.split(' ')[1] === 'b' ? 'black' : 'white')

// The main line: the first reply at every node.
function mainLine(line: CoverLine): CoverMove[] {
  const out: CoverMove[] = []
  let parent: string | null = null
  for (;;) {
    const next = line.moves.find((move) => move.parentId === parent)
    if (!next) return out
    out.push(next)
    parent = next.id
  }
}

// How many half-moves from the start come before a branch label such as "2.d4" (2) or
// "2...Cc6" (3). Null when the label has no move number.
export function pliesBeforeBranch(branch: string): number | null {
  const match = /^(\d+)(\.\.\.|\.)/.exec(branch.trim())
  if (!match) return null
  const number = Number(match[1])
  return (number - 1) * 2 + (match[2] === '...' ? 1 : 0)
}

// "1.e4 e6 2.d4": SANs numbered from the line's starting position.
export function numberMoves(initialFen: string, sans: string[]): string {
  const parts = initialFen.split(' ')
  let number = Number(parts[5]) || 1
  let side: PlayerColor = parts[1] === 'b' ? 'black' : 'white'
  const out: string[] = []
  sans.forEach((san, index) => {
    if (side === 'white') out.push(`${number}.${san}`)
    else out.push(index === 0 ? `${number}...${san}` : san)
    if (side === 'black') number++
    side = side === 'white' ? 'black' : 'white'
  })
  return out.join(' ')
}

// Without branches (or a label we cannot read), the cover shows the first two moves of each side.
const DEFAULT_PLIES = 4

export function courseCover(line: CoverLine, branch: string | null): CourseCover | null {
  const moves = mainLine(line)
  const firstOwn = moves.findIndex((move) => !move.isOpponentResponse)
  if (firstOwn < 0) return null

  const ownFen = firstOwn === 0 ? line.initialFen : moves[firstOwn - 1].fen
  const player = sideOf(ownFen)

  const wanted = (branch ? pliesBeforeBranch(branch) : null) ?? DEFAULT_PLIES
  const plies = Math.min(Math.max(wanted, 1), moves.length)
  return {
    fen: moves[plies - 1].fen,
    moves: numberMoves(line.initialFen, moves.slice(0, plies).map((move) => move.san)),
    player,
  }
}

export interface PromiseLesson {
  name: string
  branch: string | null
}

const join = (items: string[]): string =>
  items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`

const MAX_NAMED = 3

// One sentence of what the course teaches, from its lessons: the replies it answers and the
// variations it names. "Com as pretas, contra 2.d4, 2.Cf3 e 2.e5. Variante da Troca, Variante
// Winawer, Ataque Steinitz e mais 4."
export function coursePromise(lessons: PromiseLesson[], player: PlayerColor | null): string | null {
  const branches = [...new Set(lessons.map((l) => l.branch).filter((b): b is string => Boolean(b)))]
  // Lessons named by their moves ("2.Cf3 d5 3.exd5") say nothing a reader can recognise.
  const names = [...new Set(lessons.map((l) => l.name.split(',')[0].trim()).filter((n) => n && !/^\d/.test(n)))]

  const side = player === 'white' ? 'Com as brancas' : player === 'black' ? 'Com as pretas' : null
  const against = branches.length > 0 ? `contra ${join(branches)}` : null
  const first = [side, against].filter(Boolean).join(', ')

  let named: string | null = null
  if (names.length > 0) {
    const listed = names.slice(0, MAX_NAMED)
    const rest = names.length - listed.length
    named = rest > 0 ? `${listed.join(', ')} e mais ${rest}` : join(listed)
  }

  const sentences = [first, named].filter((s): s is string => Boolean(s))
  if (sentences.length === 0) return null
  return sentences.map((s) => `${s}.`).join(' ')
}
