import { courseKeyOf, type BuyPlace, type OpeningDetail, type PriceNow } from '@chess-openings/domain'
import { format, formatDay } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { buyLink } from './buy-link'
import { formatMoney } from './money'

/** Where a course is bought and for how much. */
export interface CourseSale {
  href: string
  price: string | null
  // What the house charges; null when the course is sold on the author's own site.
  here: PriceNow | null
}

type Sold = Pick<OpeningDetail, 'slug' | 'family' | 'offer' | 'price'>

/** The house's own page comes before the author's; null for a course that is not on sale. */
export function courseSale(opening: Sold, place: BuyPlace, locale: Locale): CourseSale | null {
  const { offer, price } = opening
  if (price) return { href: `/comprar/${courseKeyOf(opening)}`, price: formatMoney(locale, price.amount, price.currency), here: price }
  return offer?.buyUrl ? { href: buyLink(offer.buyUrl, place), price: offer.priceText, here: null } : null
}

/** What a buyer of a course still being made has to know before paying, one sentence each. */
export function presaleTerms(price: PriceNow, locale: Locale, t: Messages['purchase']['presale']): string[] {
  const { arrivesOn, presaleEndsOn, laterAmount, currency } = price
  if (!arrivesOn) return []
  const terms = [format(t.arrives, { date: formatDay(locale, arrivesOn) }), t.notMade]
  if (presaleEndsOn && laterAmount !== null) terms.push(format(t.until, { date: formatDay(locale, presaleEndsOn), price: formatMoney(locale, laterAmount, currency) }))
  return terms
}

/** How the course reaches the buyer, for the slip beside the cover. */
export function saleSteps({ here }: CourseSale, author: string | null, locale: Locale, t: Messages): string[] {
  if (here) return [t.purchase.steps.pay, ...(here.arrivesOn ? presaleTerms(here, locale, t.purchase.presale) : [t.purchase.steps.open])]
  const { how } = t.access.buy
  return [author ? format(how.pay, { author }) : how.payElsewhere, how.code, how.open]
}

/** The same in one line, for the offer at the end of a lesson. */
export function saleInShort({ here }: CourseSale, author: string | null, locale: Locale, t: Messages): string {
  if (here) return here.arrivesOn ? format(t.purchase.howPresale, { date: formatDay(locale, here.arrivesOn) }) : t.purchase.how
  const { invite } = t.access
  return author ? format(invite.how, { author }) : invite.howElsewhere
}
