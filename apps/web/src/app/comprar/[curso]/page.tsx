import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { courseKeyOf, isGuestEmail } from '@chess-openings/domain'
import { PublicHeader } from '@/components/layout/PublicHeader'
import { LegalNote } from '@/components/legal/LegalNote'
import { BookCover } from '@/components/notebook'
import { format, plural } from '@/i18n/format'
import { getI18n } from '@/i18n/server'
import { apiClient } from '@/lib/api-client'
import { openingBook } from '@/lib/book-offer'
import { countries } from '@/lib/countries'
import { courseSale, presaleTerms } from '@/lib/course-sale'
import { loginPathFor } from '@/lib/safe-next-path'
import { getSession } from '@/lib/session'
import { BuyForm } from './BuyForm'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.purchase.title, robots: { index: false } }
}

// The last page before the card: the course, its price, what a presale promises and the one question
// the house has to ask. What it cannot sell is said here, never by a refused card.
export default async function BuyPage({ params }: { params: Promise<{ curso: string }> }) {
  const [{ curso }, session, { t, locale }] = await Promise.all([params, getSession(), getI18n()])
  const opening = await apiClient.openings.findBySlug(curso, session?.apiToken)
  if (!opening) notFound()
  const course = courseKeyOf(opening)
  const sale = courseSale(opening, 'curso', locale)
  // Already bought, or not sold here (any more): its own page has the rest. An administrator opens
  // every course without buying it, and still has to try the purchase.
  if (!sale?.here || (opening.access.granted && session?.role !== 'ADMIN')) redirect(`/openings/${course}`)

  const { purchase } = t
  const book = openingBook(opening, locale, t)
  const author = opening.offer?.author ?? null
  const email = session && !isGuestEmail(session.email) ? session.email : null
  const terms = presaleTerms(sale.here, locale, purchase.presale)

  return (
    <div className="flex min-h-dvh flex-col bg-surface-app">
      <PublicHeader homeLabel={t.home.header.home} />
      <main className="flex flex-1 items-start justify-center px-4 pt-4 pb-6 sm:items-center sm:px-6">
        <div className="grid w-full max-w-md grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-4 sm:max-w-3xl sm:gap-x-14">
          <BookCover
            name={book.name}
            language={book.language}
            cloth={book.cloth}
            side={null}
            badge={null}
            board={book.board}
            lessons={book.lessons}
            small
            className="shrink-0 [zoom:0.7] sm:row-span-2 sm:[zoom:1.45]"
          />
          <div className="min-w-0 sm:self-end">
            <h1 lang={book.language} className="font-display text-title font-medium leading-[1.06] tracking-[-0.02em] text-ink-900 [overflow-wrap:anywhere] sm:text-display">
              {book.name}
            </h1>
            {author && <p className="mt-1.5 text-body leading-tight text-ink-900 [overflow-wrap:anywhere]">{format(t.book.by, { author: author.name })}</p>}
            <p className="mt-1.5 text-body leading-snug text-ink-700">{plural(locale, opening.lessons.length, t.access.buy.lessons)}.</p>
            {book.language !== locale && <p className="mt-1 text-body leading-snug text-ink-700">{t.common.courseLanguage.notice[book.language]}.</p>}
          </div>
          <div className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:self-start">
            <p className="font-display text-title font-semibold leading-tight text-ink-900">
              {sale.price}
              {sale.here.laterAmount !== null && <span className="ml-2.5 text-body font-medium text-margin-ink">{purchase.presale.name}</span>}
            </p>
            {terms.length > 0 && (
              <ul className="mt-2 space-y-1.5 text-body leading-snug text-ink-900 text-pretty">
                {terms.map((term) => (
                  <li key={term}>{term}</li>
                ))}
              </ul>
            )}
            <BuyForm course={course} price={sale.price ?? ''} countries={countries(locale)}>
              <p className="mt-4 text-body leading-snug text-ink-700 [overflow-wrap:anywhere]">
                {email ? (
                  format(purchase.toAccount, { email })
                ) : (
                  <>
                    {purchase.noAccount}{' '}
                    <Link href={loginPathFor(`/comprar/${course}`)} className="link-pen whitespace-nowrap">
                      {purchase.haveAccount}
                    </Link>
                  </>
                )}
              </p>
            </BuyForm>
            <p className="mt-2.5 text-caption leading-snug text-ink-600">{purchase.where}</p>
            <LegalNote className="mt-1" />
          </div>
        </div>
      </main>
    </div>
  )
}
