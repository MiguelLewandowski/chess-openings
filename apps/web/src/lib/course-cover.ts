import type { Language } from '@chess-openings/domain'
import { LOCALE_TAG, type Locale } from '@/i18n/locales'
import { format } from '@/i18n/format'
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

export interface PromiseLesson {
  name: string
  branch: string | null
}

// "a, b e c" / "a, b, and c" / "a, b y c": the list the way the language joins it.
export function listText(locale: Locale, items: string[]): string {
  return new Intl.ListFormat(LOCALE_TAG[locale], { type: 'conjunction' }).format(items)
}

export interface PromiseWords {
  withWhite: string
  withBlack: string
  against: string
  more: string
}

const MAX_NAMED = 3

// Articles that open a lesson title ("O sacrifício em f7", "The queen trade", "La trampa de
// Légal"). None of them is ever part of a proper name, so lowering them is always safe; any
// other first word (Variante, Defesa, Ataque, Caro-Kann…) may be a name and stays as written.
const ARTICLES = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'the', 'an', 'el', 'la', 'los', 'las', 'un', 'una'])

// A title that goes in the middle of a sentence: its leading article in lower case.
export function midSentence(title: string): string {
  const [first] = title.split(' ', 1)
  return ARTICLES.has(first.toLowerCase()) && title.includes(' ') ? first.toLowerCase() + title.slice(first.length) : title
}

// One sentence of what the course teaches, from its lessons: the replies it answers and the
// variations it names. "Com as pretas, contra 2.d4, 2.Cf3 e 2.e5. Variante da Troca, Variante
// Winawer, Ataque Steinitz e mais 4." The frame is in the interface language; the moves and
// the variation names stay as the course writes them.
export function coursePromise(
  lessons: PromiseLesson[],
  player: PlayerColor | null,
  locale: Locale,
  words: PromiseWords,
): string | null {
  const branches = [...new Set(lessons.map((l) => l.branch).filter((b): b is string => Boolean(b)))]
  // Lessons named by their moves ("2.Cf3 d5 3.exd5") say nothing a reader can recognise.
  const names = [...new Set(lessons.map((l) => l.name.split(',')[0].trim()).filter((n) => n && !/^\d/.test(n)))]

  const side = player === 'white' ? words.withWhite : player === 'black' ? words.withBlack : null
  const against = branches.length > 0 ? format(words.against, { list: listText(locale, branches) }) : null
  const first = [side, against].filter(Boolean).join(', ')

  let named: string | null = null
  if (names.length > 0) {
    // Only the first name opens the sentence; the others follow a comma or "e".
    const listed = names.slice(0, MAX_NAMED).map((name, i) => (i === 0 ? name : midSentence(name)))
    const rest = names.length - listed.length
    named = listText(locale, rest > 0 ? [...listed, format(words.more, { count: rest })] : listed)
  }

  const sentences = [first, named].filter((s): s is string => Boolean(s))
  if (sentences.length === 0) return null
  return sentences.map((s) => `${s}.`).join(' ')
}
