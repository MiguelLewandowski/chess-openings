import type { CourseAuthor, OpeningDetail } from '@chess-openings/domain'
import { format, formatNumber } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { openingBook, type BookOfferView } from './book-offer'
import { lessonTitleParts } from './lesson-title'
import { openingView } from './opening-paths'

/** The course a code has just opened: plain data, so the server action can hand it to the screen. */
export interface OwnedCourseView {
  // Null when nobody could say which book it is: the course is the student's all the same.
  book: BookOfferView | null
  author: Pick<CourseAuthor, 'name' | 'photo'> | null
  // Straight to the first lesson not done yet; the course page when there is a path to choose or
  // no lesson left. `lesson` is the lesson's name, in the course's language.
  action: { label: string; href: string; lesson: string | null }
}

export function ownedCourse(opening: OpeningDetail, locale: Locale, t: Messages): OwnedCourseView {
  const { author } = opening.offer ?? { author: null }
  const next = openingView(opening, { switching: false }) === 'choose' ? undefined : opening.lessons.find((lesson) => lesson.id === opening.track.nextLessonId)
  return {
    book: openingBook(opening, locale, t),
    author: author && { name: author.name, photo: author.photo },
    action: next
      ? { label: format(t.book.playFirst, { number: formatNumber(locale, next.order) }), href: `/lessons/${next.id}`, lesson: lessonTitleParts(next.title, opening.name).name }
      : { label: t.access.redeem.open, href: `/openings/${opening.slug}`, lesson: null },
  }
}
