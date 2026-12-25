import type { BuyPlace, OpeningDetail } from '@chess-openings/domain'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { openingBook, type BookOfferView } from './book-offer'
import { paywalledLessonIds } from './course-access'
import { courseSale, saleInShort } from './course-sale'

/** A course offered to who has just played what it gives for free: words and addresses, ready to draw. */
export interface CourseInviteView {
  book: BookOfferView
  // "As outras 7 lições abrem com o curso completo."
  rest: string
  // How it is bought; null for a course that is not on sale.
  how: string | null
  // Where it is bought, with what counts the touch, or, when it is not on sale, the course page.
  action: { label: string; href: string; buy: { course: string; place: BuyPlace } | null }
  // Where who already has the code uses it.
  code: { label: string; href: string } | null
}

/** The same offer in one line, for a free lesson with another ahead; null for a course not on sale. */
export function courseLine(opening: OpeningDetail, locale: Locale, t: Messages): { label: string; href: string } | null {
  const sale = courseSale(opening, 'fim', locale)
  if (!sale) return null
  const label = plural(locale, opening.lessons.length, t.access.invite.whole)
  return { label: sale.price ? `${label}, ${sale.price}` : label, href: `/openings/${opening.slug}` }
}

export function courseInvite(opening: OpeningDetail, place: BuyPlace, locale: Locale, t: Messages): CourseInviteView {
  const { invite, buy } = t.access
  const sale = courseSale(opening, place, locale)
  return {
    book: openingBook(opening, locale, t),
    rest: plural(locale, paywalledLessonIds(opening).size, invite.rest),
    how: sale && saleInShort(sale, opening.offer?.author?.name ?? null, locale, t),
    action: sale
      ? { label: sale.price ? format(buy.actionFor, { price: sale.price }) : buy.action, href: sale.href, buy: { course: opening.slug, place } }
      : { label: invite.see, href: `/openings/${opening.slug}`, buy: null },
    code: sale ? { label: buy.haveCode, href: '/resgatar' } : null,
  }
}
