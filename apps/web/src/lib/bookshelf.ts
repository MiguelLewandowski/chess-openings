import type { Language, OpeningCover } from '@chess-openings/domain'
import type { Locale } from '@/i18n/locales'
import { courseCover, type CourseCover } from './course-cover'

// The landing page's shelf: the catalog as books. The courses of the visitor's language face
// out with their cover; the tutorial and the courses written in another language stand by
// their spine, the tutorial on the left and the other languages on the right.

export interface ShelfCourse {
  slug: string
  language: Language
  isTutorial: boolean
}

export interface Shelf<T extends ShelfCourse> {
  before: T[]
  covers: T[]
  after: T[]
  // The book "Abrir o primeiro livro" opens: the first cover.
  featured: T | null
}

// Slug order, so the shelf does not move when the API changes its own.
const bySlug = <T extends ShelfCourse>(items: T[]) => [...items].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))

export function arrangeShelf<T extends ShelfCourse>(catalog: readonly T[], locale: Locale): Shelf<T> {
  const courses = bySlug(catalog.filter((c) => !c.isTutorial))
  const covers = courses.filter((c) => c.language === locale)
  // The visitor's tutorial nearest the covers.
  const before = bySlug(catalog.filter((c) => c.isTutorial)).sort((a, b) => Number(b.language === locale) - Number(a.language === locale))
  return {
    before,
    covers,
    after: courses.filter((c) => c.language !== locale),
    featured: covers[0] ?? null,
  }
}

// Book cloths; their colors live in globals.css (--cloth-*), tuned for the light and dark themes.
export const CLOTHS = ['slate', 'green', 'walnut', 'navy', 'wine', 'plum', 'ochre'] as const
export type Cloth = (typeof CLOTHS)[number]

// The tutorial is bound in ochre; a course gets one of the other cloths from its slug, so its
// color never changes from one visit to the next (nor when a new course arrives).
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

export function clothFor(slug: string, isTutorial = false): Cloth {
  if (isTutorial) return 'ochre'
  return COURSE_CLOTHS[hash(slug) % COURSE_CLOTHS.length]
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// The board on a cover: the gallery's rule (the position right before the first lesson's
// branch), applied to the line the API gives visitors.
export function shelfCover(cover: OpeningCover | undefined): CourseCover | null {
  if (!cover || cover.moves.length === 0) return null
  return courseCover({ initialFen: cover.initialFen ?? START_FEN, moves: cover.moves }, cover.branch)
}
