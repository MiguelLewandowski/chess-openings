import { librarySubject, readingState } from '@chess-openings/domain'

// Why the library offers this book, the one line over its name on the desk:
// reading: it is the book the student is in · first: nobody needs anything to begin it ·
// tutorial: the next one for a beginner · opening: the first opening of who can already play ·
// next: another book was finished.
export type DeskReason = 'reading' | 'first' | 'tutorial' | 'opening' | 'next'

export type DeskCandidate = Parameters<typeof librarySubject>[0] & Parameters<typeof readingState>[0]

export function deskReason(book: DeskCandidate, books: readonly DeskCandidate[], reading: boolean): DeskReason {
  if (reading) return 'reading'
  if (book.isTutorial) return books.some((b) => b.done > 0) ? 'tutorial' : 'first'
  const finishedOne = books.some((b) => !b.isTutorial && readingState(b) === 'finished')
  return finishedOne || librarySubject(book) === 'endgames' ? 'next' : 'opening'
}
