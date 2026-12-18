import { isStartingPosition } from './SparringGame'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG } from './TutorialSequence'

// Where a book stands in the library, and which one to offer next.
//
//   start    – the tutorials (how the pieces move, the fundamentals);
//   white    – opening courses played with White;
//   black    – ... with Black;
//   endgames – courses whose first lesson starts from a set-up position, not from the first move;
//   other    – side unknown (a paid course without a free sample has no cover).
// An endgame book is played with White too, but it is not an opening "with White".

export type LibrarySubject = 'start' | 'white' | 'black' | 'endgames' | 'other'
export const LIBRARY_SUBJECTS: readonly LibrarySubject[] = ['start', 'white', 'black', 'endgames', 'other']

export interface SubjectCourse {
  isTutorial: boolean
  // The position the first lesson starts from; null when unknown or the initial position.
  startFen: string | null
  // The side the student plays, from the cover's line; null when unknown.
  side: 'white' | 'black' | null
}

export function librarySubject(course: SubjectCourse): LibrarySubject {
  if (course.isTutorial) return 'start'
  if (course.startFen && !isStartingPosition(course.startFen)) return 'endgames'
  return course.side ?? 'other'
}

export interface LibraryCourse extends SubjectCourse {
  slug: string
  done: number
  total: number
}

export type ReadingState = 'new' | 'reading' | 'finished'

export function readingState({ done, total }: { done: number; total: number }): ReadingState {
  if (done <= 0 || total <= 0) return 'new'
  return done >= total ? 'finished' : 'reading'
}

// Endgame books from the easiest to the hardest (the importer makes slugs from the names).
const ENDGAME_ORDER = ['finais-que-todo-mundo', 'finais-de-torre', 'finais-de-bispo']
const TUTORIAL_ORDER = [FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG]
const rank = (list: readonly string[], slug: string) => {
  const i = list.findIndex((prefix) => slug.startsWith(prefix))
  return i === -1 ? list.length : i
}
const bySlug = (a: { slug: string }, b: { slug: string }) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)

// The order a student takes the books: by subject, then tutorials and endgames in sequence, the
// rest by slug (so a shelf does not move when the API changes its own order).
export function inStudyOrder<T extends LibraryCourse>(books: readonly T[]): T[] {
  return [...books].sort(
    (a, b) =>
      LIBRARY_SUBJECTS.indexOf(librarySubject(a)) - LIBRARY_SUBJECTS.indexOf(librarySubject(b)) ||
      rank(TUTORIAL_ORDER, a.slug) - rank(TUTORIAL_ORDER, b.slug) ||
      rank(ENDGAME_ORDER, a.slug) - rank(ENDGAME_ORDER, b.slug) ||
      bySlug(a, b),
  )
}

export function bySubject<T extends LibraryCourse>(books: readonly T[]): { subject: LibrarySubject; books: T[] }[] {
  const ordered = inStudyOrder(books)
  return LIBRARY_SUBJECTS.map((subject) => ({ subject, books: ordered.filter((b) => librarySubject(b) === subject) })).filter(
    (group) => group.books.length > 0,
  )
}

// The book on the desk: the one studied last (continueSlug), else the furthest along. With
// nothing being read, a first book: how the pieces move for whoever does not know them yet, an
// opening for whoever answered they do (the tutorials stay on the shelf for them).
export function deskBook<T extends LibraryCourse>(books: readonly T[], { continueSlug, knowsMoves }: { continueSlug: string | null; knowsMoves: boolean }): T | null {
  const reading = books.filter((b) => readingState(b) === 'reading')
  const last = reading.find((b) => b.slug === continueSlug)
  if (last) return last
  if (reading.length > 0) return [...reading].sort((a, b) => b.done / b.total - a.done / a.total || bySlug(a, b))[0]
  const unread = inStudyOrder(books).filter((b) => readingState(b) === 'new')
  if (knowsMoves) return unread.find((b) => !b.isTutorial && librarySubject(b) !== 'endgames') ?? unread.find((b) => !b.isTutorial) ?? null
  return unread[0] ?? null
}
