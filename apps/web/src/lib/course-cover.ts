import type { Language } from '@chess-openings/domain'
import { lineToLanguage } from './notation-words'

// What the catalog shows of a course on its cover: the position that names the opening and the
// side the student plays.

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

// The badge of a course in another language than the interface, written in the course's own
// language so it reads the same to whoever speaks it.
export const COURSE_LANGUAGE_BADGE: Record<Language, string> = {
  pt: 'Em português',
  en: 'In English',
  es: 'En español',
}

export interface CourseCover {
  // The board on the cover: the one the course's sheet chose or, without it, the position right
  // before the opponent's choices split the course into branches (after 1.e4 e6 for the French).
  fen: string
  // The moves that lead there, numbered and in the letters of the course's language: "1.e4 e6".
  moves: string
  player: PlayerColor
}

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

// `stop` says where in the line the cover is: right before a branch label, or at its end.
export function courseCover(line: CoverLine, language: Language, stop: { branch: string | null } | 'end'): CourseCover | null {
  const moves = mainLine(line)
  const firstOwn = moves.findIndex((move) => !move.isOpponentResponse)
  if (firstOwn < 0) return null

  const ownFen = firstOwn === 0 ? line.initialFen : moves[firstOwn - 1].fen
  const player = sideOf(ownFen)

  const wanted = stop === 'end' ? moves.length : ((stop.branch ? pliesBeforeBranch(stop.branch) : null) ?? DEFAULT_PLIES)
  const plies = Math.min(Math.max(wanted, 1), moves.length)
  return {
    fen: moves[plies - 1].fen,
    moves: lineToLanguage(numberMoves(line.initialFen, moves.slice(0, plies).map((move) => move.san)), language),
    player,
  }
}
