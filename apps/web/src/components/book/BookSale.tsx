import Link from 'next/link'
import { BuyLink } from '@/components/metrics/BuyLink'
import { buttonClasses } from '@/components/ui'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { cn } from '@/lib/cn'
import { unlockSample } from '@/lib/course-access'
import { saleSteps, type CourseSale } from '@/lib/course-sale'

/**
 * The slip of a paid course: what comes, the price, where to buy it and how it reaches the reader.
 * Beside the cover on a wide page; on a phone, right after the free lesson.
 */
export function BookSale({
  course,
  sale,
  author,
  lessons,
  lead,
  locale,
  title,
  t,
}: {
  course: string
  sale: CourseSale
  author: string | null
  lessons: number
  // Buying is the page's main button: there is no free lesson left to play.
  lead: boolean
  locale: Locale
  title: string
  t: Messages
}) {
  const { buy } = t.access
  const presale = Boolean(sale.here?.arrivesOn)
  // Steps to follow, or, in a presale, terms to know: only the steps are numbered.
  const Steps = presale ? 'ul' : 'ol'
  return (
    <section aria-labelledby="curso-completo" className="printed-slip px-6 py-5">
      <h2 id="curso-completo" className="font-display text-body font-semibold leading-tight text-ink-900">
        {title}
      </h2>
      {sale.price && (
        <p className="mt-1 font-display text-title font-semibold leading-tight text-ink-900">
          {sale.price}
          {presale && <span className="ml-2.5 text-body font-medium text-margin-ink">{t.purchase.presale.name}</span>}
        </p>
      )}
      <p className="mt-1.5 text-body leading-snug text-ink-700">
        {plural(locale, lessons, buy.lessons)}. {buy.reviews}.
      </p>
      <BuyLink href={sale.href} course={course} place="curso" className={buttonClasses({ size: 'lg', variant: lead ? 'primary' : 'secondary', className: 'mt-4 w-full' })}>
        {buy.action}
      </BuyLink>
      <Steps aria-label={buy.how.title} className={cn('mt-4 text-body leading-snug text-ink-700', presale ? 'space-y-2' : 'space-y-1')}>
        {saleSteps(sale, author, locale, t).map((step, i) => (
          <li key={step} className={cn(!presale && 'grid grid-cols-[1.25rem_minmax(0,1fr)]')}>
            {!presale && (
              <span aria-hidden className="font-display font-semibold text-margin-ink">
                {i + 1}
              </span>
            )}
            {step}
          </li>
        ))}
      </Steps>
      <Link href="/resgatar" className="mt-3 inline-block py-1 text-body text-accent underline underline-offset-4 hover:text-accent-hover">
        {buy.haveCode}
      </Link>
    </section>
  )
}

/** Under the last lesson of the index: what the closed ones need, for who read that far. */
export function BookRest({ course, sale, free, total, t }: { course: string; sale: CourseSale; free: number; total: number; t: Messages['access'] }) {
  const { buy, unlock } = t
  return (
    <>
      {unlockSample(unlock, free, total)}{' '}
      <BuyLink href={sale.href} course={course} place="curso" className="link-pen">
        {sale.price ? format(buy.actionFor, { price: sale.price }) : buy.action}
      </BuyLink>
    </>
  )
}
