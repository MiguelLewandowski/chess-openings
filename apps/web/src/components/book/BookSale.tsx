import Link from 'next/link'
import type { CourseOffer } from '@chess-openings/domain'
import { BuyLink } from '@/components/metrics/BuyLink'
import { buttonClasses } from '@/components/ui'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { buyLink } from '@/lib/buy-link'
import { unlockSample } from '@/lib/course-access'

/**
 * The slip of a paid course: what comes, the price, where to buy it and how it reaches the reader.
 * Beside the cover on a wide page; on a phone, right after the free lesson. Nothing for a course
 * without an address to buy at.
 */
export function BookSale({
  course,
  offer,
  lessons,
  lead,
  locale,
  title,
  t,
}: {
  course: string
  offer: CourseOffer | null
  lessons: number
  // Buying is the page's main button: there is no free lesson left to play.
  lead: boolean
  locale: Locale
  title: string
  t: Messages['access']['buy']
}) {
  if (!offer?.buyUrl) return null
  const { how } = t
  const steps = [offer.author ? format(how.pay, { author: offer.author.name }) : how.payElsewhere, how.code, how.open]
  return (
    <section aria-labelledby="curso-completo" className="printed-slip px-6 py-5">
      <h2 id="curso-completo" className="font-display text-body font-semibold leading-tight text-ink-900">
        {title}
      </h2>
      {offer.priceText && <p className="mt-1 font-display text-title font-semibold leading-tight text-ink-900">{offer.priceText}</p>}
      <p className="mt-1.5 text-body leading-snug text-ink-700">
        {plural(locale, lessons, t.lessons)}. {t.reviews}.
      </p>
      <BuyLink href={buyLink(offer.buyUrl, 'curso')} course={course} place="curso" className={buttonClasses({ size: 'lg', variant: lead ? 'primary' : 'secondary', className: 'mt-4 w-full' })}>
        {t.action}
      </BuyLink>
      <ol aria-label={how.title} className="mt-4 space-y-1 text-body leading-snug text-ink-700">
        {steps.map((step, i) => (
          <li key={step} className="grid grid-cols-[1.25rem_minmax(0,1fr)]">
            <span aria-hidden className="font-display font-semibold text-margin-ink">
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
      <Link href="/resgatar" className="mt-3 inline-block py-1 text-body text-accent underline underline-offset-4 hover:text-accent-hover">
        {t.haveCode}
      </Link>
    </section>
  )
}

/** Under the last lesson of the index: what the closed ones need, for who read that far. */
export function BookRest({ course, offer, free, total, t }: { course: string; offer: CourseOffer | null; free: number; total: number; t: Messages['access'] }) {
  const { buy, unlock } = t
  return (
    <>
      {unlockSample(unlock, free, total)}{' '}
      {offer?.buyUrl && (
        <BuyLink href={buyLink(offer.buyUrl, 'curso')} course={course} place="curso" className="link-pen">
          {offer.priceText ? format(buy.actionFor, { price: offer.priceText }) : buy.action}
        </BuyLink>
      )}
    </>
  )
}
