import { byTutorialSequence, librarySubject, type Language, type OpeningCover } from '@chess-openings/domain'
import type { Locale } from '@/i18n/locales'
import { courseCover, type CourseCover } from './course-cover'

// The landing page's shelf: the catalog as books, every one facing out with its cover. The
// tutorials come first, then the courses written in the visitor's language, then the others
// (which carry a small badge of their language on the cover).

export interface ShelfCourse {
  slug: string
  language: Language
  isTutorial: boolean
}

export interface Shelf<T extends ShelfCourse> {
  books: T[]
  // The courses (not tutorials) in the visitor's language: the hero counts their lessons.
  inLocale: T[]
  // The book "Abrir o primeiro livro" opens: the first course in the visitor's language.
  featured: T | null
}

// Slug order, so the shelf does not move when the API changes its own.
const bySlug = <T extends ShelfCourse>(items: T[]) => [...items].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))

export function arrangeShelf<T extends ShelfCourse>(catalog: readonly T[], locale: Locale): Shelf<T> {
  const courses = bySlug(catalog.filter((c) => !c.isTutorial))
  const inLocale = courses.filter((c) => c.language === locale)
  // The visitor's tutorials first, in the order a beginner takes them.
  const tutorials = catalog
    .filter((c) => c.isTutorial)
    .sort((a, b) => Number(b.language === locale) - Number(a.language === locale) || byTutorialSequence(a, b))
  return {
    books: [...tutorials, ...inLocale, ...courses.filter((c) => c.language !== locale)],
    inLocale,
    featured: inLocale[0] ?? null,
  }
}

// Book cloths; their colors live in globals.css (--cloth-*), tuned for the light and dark themes.
export const CLOTHS = ['slate', 'green', 'walnut', 'navy', 'wine', 'plum', 'ochre'] as const
export type Cloth = (typeof CLOTHS)[number]

// The tutorial is bound in ochre; a course gets one of the other cloths from its slug, so its
// color never changes from one visit to the next (nor when a new course arrives). A path of a
// family is the family's book, whichever address it was opened by.
const COURSE_CLOTHS = CLOTHS.filter((cloth) => cloth !== 'ochre')

function hash(text: string): number {
  // FNV-1a: small, stable and spreads short strings well.
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

export function clothFor({ slug, family, isTutorial }: { slug: string; family: string | null; isTutorial: boolean }): Cloth {
  if (isTutorial) return 'ochre'
  return COURSE_CLOTHS[hash(family ?? slug) % COURSE_CLOTHS.length]
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// The board on a cover, from the line the API gives visitors.
export function shelfCover(cover: OpeningCover | null | undefined, language: Language): CourseCover | null {
  if (!cover || cover.moves.length === 0) return null
  return courseCover({ initialFen: cover.initialFen ?? START_FEN, moves: cover.moves }, language, cover.chosen ? 'end' : { branch: cover.branch })
}

// A tutorial whose sheet chose no line shows the board as the game starts.
export const TUTORIAL_COVER: CourseCover = { fen: START_FEN, moves: '', player: 'white' }

export function bookCover(course: { isTutorial: boolean }, cover: CourseCover | null | undefined): CourseCover | null {
  return cover ?? (course.isTutorial ? TUTORIAL_COVER : null)
}

// An opening for one side, not the tutorial nor an endgame book: the kind whose lessons quote how
// often a move is played.
export function isOpeningBook(book: Parameters<typeof librarySubject>[0]): boolean {
  return ['white', 'black'].includes(librarySubject(book))
}

// The line under a book's name: "em inglês, de brancas, 15 lições". Each part starts in lower
// case ("with White" keeps its White) and breaks only between parts where it can.
export function bookNote(parts: (string | null | false | undefined)[]): string {
  return parts
    .filter((part): part is string => Boolean(part))
    .map((part) => (part[0].toLowerCase() + part.slice(1)).replaceAll(' ', '\u00a0'))
    .join(', ')
}

// The small print over a cover's title: "Tutorial", "De brancas", "De pretas" or "Finais". An
// endgame book is played with White, but it is not an opening "with White".
export function coverSide(
  course: { isTutorial: boolean },
  cover: CourseCover | null,
  startFen: string | null,
  t: { tutorial: string; white: string; black: string; endgames: string },
): string | null {
  const subject = librarySubject({ isTutorial: course.isTutorial, startFen, side: cover?.player ?? null })
  return subject === 'start' ? t.tutorial : subject === 'other' ? null : t[subject]
}
