import type { OpeningDetail } from '@chess-openings/domain'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { bookLines } from './arrival-text'
import { bookCover, clothFor, shelfCover, type Cloth } from './bookshelf'
import type { ArrivalBook } from './load-arrival'

/** A book as the diagnosis and the quiz hand it over: plain data, so a client screen can hold it. */
export interface BookOfferView {
  name: string
  subtitle: string | null
  // "15 lições, de brancas"
  details: string
  lessons: string
  language: Locale
  // "Este livro está em português", when it is not in the language of the page.
  languageNotice: string | null
  cloth: Cloth
  board: { fen: string; orientation: 'white' | 'black'; label: string } | null
}

export function bookOffer(book: ArrivalBook, locale: Locale, t: Messages): BookOfferView {
  const { name, subtitle, lessons, details } = bookLines(book, locale, t.home.shelf)
  return {
    name,
    subtitle: subtitle ?? null,
    details,
    lessons,
    language: book.language,
    languageNotice: book.language === locale ? null : t.common.courseLanguage.notice[book.language],
    cloth: clothFor(book),
    board: book.cover ? { fen: book.cover.fen, orientation: book.cover.player, label: '' } : null,
  }
}

/** The same book, from the course's own page: the only one that shows a draft's. */
export function openingBook(opening: OpeningDetail, locale: Locale, t: Messages): BookOfferView {
  const cover = bookCover(opening, shelfCover(opening.cover, opening.language))
  return bookOffer({ ...opening, lessonCount: opening.lessons.length, cover, startFen: opening.cover?.initialFen ?? null }, locale, t)
}
