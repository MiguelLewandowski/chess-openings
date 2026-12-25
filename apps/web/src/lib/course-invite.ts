import type { BuyPlace, OpeningDetail } from '@chess-openings/domain'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { openingBook, type BookOfferView } from './book-offer'
import { buyLink } from './buy-link'
import { paywalledLessonIds } from './course-access'

/** A course offered to who has just played what it gives for free: words and addresses, ready to draw. */
export interface CourseInviteView {
  book: BookOfferView
  // "As outras 7 lições abrem com o curso completo."
  rest: string
  // How it is bought; null for a course that is not sold on a site.
  how: string | null
  // The author's checkout, with what counts the touch, or, without one, the course page.
  action: { label: string; href: string; buy: { course: string; place: BuyPlace } | null }
  // Where who already has the code uses it.
  code: { label: string; href: string } | null
}

/** The same offer in one line, for a free lesson with another ahead; null for a course not on sale. */
export function courseLine(opening: OpeningDetail, locale: Locale, t: Messages): { label: string; href: string } | null {
  const { buyUrl, priceText } = opening.offer ?? {}
  if (!buyUrl) return null
  const label = plural(locale, opening.lessons.length, t.access.invite.whole)
  return { label: priceText ? `${label}, ${priceText}` : label, href: `/openings/${opening.slug}` }
}

export function courseInvite(opening: OpeningDetail, place: BuyPlace, locale: Locale, t: Messages): CourseInviteView {
  const { invite, buy } = t.access
  const { buyUrl = null, priceText = null, author = null } = opening.offer ?? {}
  return {
    book: openingBook(opening, locale, t),
    rest: plural(locale, paywalledLessonIds(opening).size, invite.rest),
    how: buyUrl && (author ? format(invite.how, { author: author.name }) : invite.howElsewhere),
    action: buyUrl
      ? { label: priceText ? format(buy.actionFor, { price: priceText }) : buy.action, href: buyLink(buyUrl, place), buy: { course: opening.slug, place } }
      : { label: invite.see, href: `/openings/${opening.slug}`, buy: null },
    code: buyUrl ? { label: buy.haveCode, href: '/resgatar' } : null,
  }
}
