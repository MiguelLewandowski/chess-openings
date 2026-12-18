import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG } from '@chess-openings/domain'
import { readingState, type LibraryBook } from './library'

// Prototype (/openings?v=1..5): the library sorted by subject and by the order a student takes
// the books, for the owner to compare five layouts. Not the default yet.
//
//   start    – the tutorials (how the pieces move, the fundamentals), in sequence;
//   white    – opening courses played with White;
//   black    – ... with Black;
//   endgames – courses that start from an endgame position, not from the first move;
//   other    – side unknown (a paid course without a free sample has no cover).

export type Subject = 'start' | 'white' | 'black' | 'endgames' | 'other'
export const SUBJECTS: readonly Subject[] = ['start', 'white', 'black', 'endgames', 'other']

export interface SubjectBook extends LibraryBook {
  // The first lesson starts from a set-up position instead of the initial one.
  endgame: boolean
}

// Endgame books from the easiest to the hardest; the importer makes slugs from the names.
const ENDGAME_ORDER = ['finais-que-todo-mundo', 'finais-de-torre', 'finais-de-bispo']
const endgameRank = (slug: string) => {
  const rank = ENDGAME_ORDER.findIndex((prefix) => slug.startsWith(prefix))
  return rank === -1 ? ENDGAME_ORDER.length : rank
}
const TUTORIAL_ORDER = [FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG]
const tutorialRank = (slug: string) => {
  const rank = TUTORIAL_ORDER.indexOf(slug)
  return rank === -1 ? TUTORIAL_ORDER.length : rank
}
const bySlug = (a: LibraryBook, b: LibraryBook) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)

export function subjectOf(book: SubjectBook): Subject {
  if (book.isTutorial) return 'start'
  if (book.endgame) return 'endgames'
  if (book.side === 'white') return 'white'
  if (book.side === 'black') return 'black'
  return 'other'
}

// Within a subject: the order a student takes them (tutorials and endgames), else by slug.
export function inStudyOrder<T extends SubjectBook>(books: readonly T[]): T[] {
  return [...books].sort(
    (a, b) =>
      SUBJECTS.indexOf(subjectOf(a)) - SUBJECTS.indexOf(subjectOf(b)) ||
      tutorialRank(a.slug) - tutorialRank(b.slug) ||
      endgameRank(a.slug) - endgameRank(b.slug) ||
      bySlug(a, b),
  )
}

export function bySubject<T extends SubjectBook>(books: readonly T[]): { subject: Subject; books: T[] }[] {
  const ordered = inStudyOrder(books)
  return SUBJECTS.map((subject) => ({ subject, books: ordered.filter((b) => subjectOf(b) === subject) })).filter((g) => g.books.length > 0)
}

// The book to open next: the one being read last (continueSlug), else the furthest along, else
// the first one not finished in study order.
export function nextBook<T extends SubjectBook>(books: readonly T[], continueSlug: string | null): T | null {
  const reading = books.filter((b) => readingState(b) === 'reading')
  const last = reading.find((b) => b.slug === continueSlug)
  if (last) return last
  if (reading.length > 0) return [...reading].sort((a, b) => b.done / b.total - a.done / a.total || bySlug(a, b))[0]
  return inStudyOrder(books).find((b) => readingState(b) === 'new') ?? null
}
