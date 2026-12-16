import { byTutorialSequence, type Language } from '@chess-openings/domain'
import type { Locale } from '@/i18n/locales'
import type { PlayerColor } from './course-cover'

// The logged-in catalog as a library: the same cloth books as the landing's shelf, sorted onto
// shelves by what the student wants to pick. A book stands on exactly one shelf, so "where is my
// course?" always has one answer.
//
//   reading  – courses started and not finished (any language, the tutorial too), the one
//              studied last first, then the furthest along;
//   white    – the interface language's courses played with White,
//   black    – ... with Black,
//   more     – ... whose side is unknown (a paid course without a free sample has no cover),
//   start    – the interface language's tutorials, in the order a beginner takes them,
//   language – one shelf per other language, its tutorials first.
// A finished course goes back to its side shelf, after the ones still to read.

export interface LibraryBook {
  slug: string
  language: Language
  isTutorial: boolean
  side: PlayerColor | null
  done: number
  total: number
}

export type ShelfKind = 'reading' | 'white' | 'black' | 'more' | 'start' | 'language'

export interface LibraryShelf<T extends LibraryBook> {
  kind: ShelfKind
  // The language of the books on it: the interface's, except on a 'language' shelf.
  language: Language
  books: T[]
}

export type ReadingState = 'new' | 'reading' | 'finished'

export function readingState({ done, total }: { done: number; total: number }): ReadingState {
  if (done <= 0 || total <= 0) return 'new'
  return done >= total ? 'finished' : 'reading'
}

const bySlug = (a: LibraryBook, b: LibraryBook) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)
// The ones still to read first; then slug order, so a shelf does not move when the API changes its own.
const toReadFirst = (a: LibraryBook, b: LibraryBook) =>
  Number(readingState(a) === 'finished') - Number(readingState(b) === 'finished') || bySlug(a, b)
// Tutorials: the ones still to read first, then in the order a beginner takes them.
const tutorialsInSequence = (a: LibraryBook, b: LibraryBook) =>
  Number(readingState(a) === 'finished') - Number(readingState(b) === 'finished') || byTutorialSequence(a, b)
const tutorialFirst = (a: LibraryBook, b: LibraryBook) =>
  Number(b.isTutorial) - Number(a.isTutorial) || (a.isTutorial && b.isTutorial ? tutorialsInSequence(a, b) : toReadFirst(a, b))

export function arrangeLibrary<T extends LibraryBook>(catalog: readonly T[], locale: Locale, continueSlug: string | null): LibraryShelf<T>[] {
  const share = (b: LibraryBook) => b.done / b.total
  const reading = catalog
    .filter((b) => readingState(b) === 'reading')
    .sort((a, b) => Number(b.slug === continueSlug) - Number(a.slug === continueSlug) || share(b) - share(a) || bySlug(a, b))
  const rest = catalog.filter((b) => readingState(b) !== 'reading')
  const own = rest.filter((b) => b.language === locale)
  const courses = own.filter((b) => !b.isTutorial)

  const shelves: LibraryShelf<T>[] = [
    { kind: 'reading', language: locale, books: reading },
    { kind: 'white', language: locale, books: courses.filter((b) => b.side === 'white').sort(toReadFirst) },
    { kind: 'black', language: locale, books: courses.filter((b) => b.side === 'black').sort(toReadFirst) },
    { kind: 'more', language: locale, books: courses.filter((b) => b.side === null).sort(toReadFirst) },
    { kind: 'start', language: locale, books: own.filter((b) => b.isTutorial).sort(tutorialsInSequence) },
  ]

  const others = [...new Set(rest.filter((b) => b.language !== locale).map((b) => b.language))].sort()
  for (const language of others) {
    shelves.push({ kind: 'language', language, books: rest.filter((b) => b.language === language).sort(tutorialFirst) })
  }

  return shelves.filter((shelf) => shelf.books.length > 0)
}
