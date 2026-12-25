import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { isGuestEmail } from '@chess-openings/domain'
import { PlayLesson } from '@/components/book/PlayLesson'
import { BookStage } from '@/components/course/BookStage'
import { PublicHeader } from '@/components/layout/PublicHeader'
import { LinkedText } from '@/components/legal/LinkedText'
import { buttonClasses } from '@/components/ui'
import { format, formatDay } from '@/i18n/format'
import { getI18n } from '@/i18n/server'
import { apiClient } from '@/lib/api-client'
import { CONTACT_EMAIL, contactMail } from '@/lib/contact'
import { ownedCourse } from '@/lib/owned-course'
import { returnedWords, type PurchaseOutcome } from '@/lib/purchase'
import { loginPathFor } from '@/lib/safe-next-path'
import { reportError } from '@/lib/report-error'
import { getSession } from '@/lib/session'
import { apiErrorStatus } from '@/lib/sparring'
import { KeepLooking } from './KeepLooking'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.purchase.back.title, robots: { index: false } }
}

// null: no such purchase. Any other failure counts as waiting: whoever paid must not read that
// something broke, and the page looks again by itself.
async function outcomeOf(checkoutId: string): Promise<PurchaseOutcome | null> {
  try {
    return await apiClient.checkout.comeBack(checkoutId)
  } catch (error) {
    const status = apiErrorStatus(error)
    if (status === 404 || status === 400) return null
    reportError('checkout: come back', error)
    return { status: 'WAITING' }
  }
}

// Where the payment company sends the buyer back to.
export default async function PurchasePage({ params }: { params: Promise<{ sessao: string }> }) {
  const [{ sessao }, session, { t, locale }] = await Promise.all([params, getSession(), getI18n()])
  const { back } = t.purchase
  const outcome = await outcomeOf(sessao)

  if (!outcome) {
    const mail = (
      <a href={contactMail({ subject: back.subject })} className="link-pen [overflow-wrap:anywhere]">
        {CONTACT_EMAIL}
      </a>
    )
    return (
      <Words home={t.home.header.home} title={back.unknown} courses={back.courses}>
        <LinkedText text={back.unknownBody} links={{ contact: mail }} />
      </Words>
    )
  }
  if (outcome.status === 'WAITING') {
    return (
      <Words home={t.home.header.home} title={back.waiting}>
        {back.waitingBody}
        <KeepLooking />
      </Words>
    )
  }
  if (outcome.status === 'RETURNED') {
    const { title, body } = returnedWords(outcome.reason, back)
    return (
      <Words home={t.home.header.home} title={title} courses={back.courses}>
        {body}
      </Words>
    )
  }
  // Paid without an account: the page of the code asks for one and opens the course in it.
  if (outcome.status === 'CODE') redirect(`/resgatar/${outcome.code}`)

  const signedIn = session !== null && !isGuestEmail(session.email)
  const opening = await apiClient.openings.findBySlug(outcome.course, session?.apiToken).catch(() => null)
  const owned = opening && ownedCourse(opening, locale, t)
  const coursePage = `/openings/${outcome.course}`
  const action = !signedIn ? { label: back.signIn, href: loginPathFor(coursePage), lesson: null } : (owned?.action ?? { label: t.access.redeem.open, href: coursePage, lesson: null })
  const arrivesOn = opening?.price?.arrivesOn
  return (
    <Frame home={t.home.header.home}>
      <div className="ls-enter flex w-full justify-center">
        <BookStage book={owned?.book ?? null} author={owned?.author ?? null} by={t.book.by} title={t.access.redeem.yours}>
          {arrivesOn && <p className="mt-4 text-body leading-snug text-ink-900">{format(back.arrives, { date: formatDay(locale, arrivesOn) })}</p>}
          <Link href={action.href} className={buttonClasses({ size: 'name', className: 'mt-6 w-full sm:w-auto sm:min-w-72' })}>
            {action.lesson && owned?.book ? (
              <PlayLesson name={action.lesson} language={owned.book.language}>
                {action.label}
              </PlayLesson>
            ) : (
              action.label
            )}
          </Link>
        </BookStage>
      </div>
    </Frame>
  )
}

function Words({ home, title, courses, children }: { home: string; title: string; courses?: string; children: ReactNode }) {
  return (
    <Frame home={home}>
      <div role="status" className="w-full max-w-md">
        <h1 className="font-display text-title font-medium leading-tight text-ink-900 text-balance">{title}</h1>
        <p className="mt-2 text-body leading-snug text-ink-700">{children}</p>
        {courses && (
          <Link href="/openings" className={buttonClasses({ size: 'lg', className: 'mt-6 w-full sm:w-auto' })}>
            {courses}
          </Link>
        )}
      </div>
    </Frame>
  )
}

function Frame({ home, children }: { home: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface-app">
      <PublicHeader homeLabel={home} />
      <main className="flex flex-1 items-start justify-center px-4 pt-8 pb-10 sm:items-center sm:px-6 sm:pt-6">{children}</main>
    </div>
  )
}
