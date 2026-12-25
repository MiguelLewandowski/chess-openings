import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { isGuestEmail, normalizeAccessCode, type OpeningDetail } from '@chess-openings/domain'
import { BookStage } from '@/components/course/BookStage'
import { CodeForm } from '@/components/course/CodeForm'
import { PublicHeader } from '@/components/layout/PublicHeader'
import { buttonClasses } from '@/components/ui'
import { apiClient } from '@/lib/api-client'
import { openingBook } from '@/lib/book-offer'
import { cn } from '@/lib/cn'
import { accountHref, codeProblem, type RedeemErrorCode } from '@/lib/course-access'
import { getSession } from '@/lib/session'
import { format, formatDay } from '@/i18n/format'
import { getI18n } from '@/i18n/server'
import { CodeProblem } from './CodeProblem'
import { OpenCourse } from './OpenCourse'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.access.redeem.pageTitle }
}
export const dynamic = 'force-dynamic'

interface RedeemPageProps {
  // /resgatar/XXXX is the link of the e-mail and where sign-up comes back to (safeNextPath only
  // lets plain paths through); /resgatar?codigo=XXXX is the form's and the one authors may send.
  params: Promise<{ codigo?: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

// A hand-made link may carry a stray "%", which is not worth an error page.
function decoded(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

// What the code opens, for who has no account yet. Without an answer the page says so: promising the
// course here would be a lie to whoever typed a wrong code.
async function lookUp(code: string): Promise<{ problem: RedeemErrorCode } | { opening: OpeningDetail | null }> {
  try {
    const found = await apiClient.access.preview(code)
    if (!found) return { problem: 'ACCESS_CODE_INVALID' }
    const problem = codeProblem(found.status)
    if (problem) return { problem }
    return { opening: await apiClient.openings.findBySlug(found.course).catch(() => null) }
  } catch (error) {
    return { problem: error instanceof Error && error.message.startsWith('API error 429') ? 'TOO_MANY' : 'UNKNOWN' }
  }
}

// The first page after paying. A paid course belongs to an account, never to a guest cookie: who has
// none sees the book first and then creates it; who has one gets the book opened.
export default async function RedeemPage({ params, searchParams }: RedeemPageProps) {
  const [{ codigo: segments }, query, session, { t, locale }] = await Promise.all([params, searchParams, getSession(), getI18n()])
  const { redeem } = t.access
  const typed = decoded(segments?.[0] ?? (typeof query.codigo === 'string' ? query.codigo : '')).trim()
  const code = normalizeAccessCode(typed)
  const email = session && !isGuestEmail(session.email) ? session.email : null

  if (!typed) {
    return (
      <Frame home={t.home.header.home}>
        <div className="w-full max-w-md">
          <h1 className="font-display text-title font-medium leading-tight text-ink-900">{redeem.pageTitle}</h1>
          <p className="mt-2 mb-6 text-body leading-snug text-ink-700">{redeem.intro}</p>
          <CodeForm t={redeem} />
        </div>
      </Frame>
    )
  }
  // Not even the shape of a code: nothing to ask the API.
  if (!code) {
    return (
      <Frame home={t.home.header.home}>
        <CodeProblem reason="ACCESS_CODE_INVALID" code={typed} email={email} t={redeem} />
      </Frame>
    )
  }
  if (email) {
    return (
      <Frame home={t.home.header.home}>
        <OpenCourse code={code} email={email} />
      </Frame>
    )
  }

  const found = await lookUp(code)
  if ('problem' in found) {
    return (
      <Frame home={t.home.header.home}>
        <CodeProblem reason={found.problem} code={code} email={null} t={redeem} />
      </Frame>
    )
  }
  const { opening } = found
  // Bought in a presale: the course is still being made.
  const arrivesOn = opening?.price?.arrivesOn
  return (
    <Frame home={t.home.header.home}>
      <BookStage book={opening && openingBook(opening, locale, t)} author={opening?.offer?.author ?? null} by={t.book.by} title={arrivesOn ? t.purchase.back.onItsWay : redeem.ready}>
        {arrivesOn && <p className="mt-4 text-body leading-snug text-ink-900">{format(t.purchase.back.arrives, { date: formatDay(locale, arrivesOn) })}</p>}
        <p className={cn('text-body leading-snug text-ink-700 text-pretty', arrivesOn ? 'mt-2' : 'mt-4')}>{redeem.why}</p>
        <div className="mt-5 flex flex-col items-center gap-3 sm:items-start">
          <Link href={accountHref('register', code)} className={buttonClasses({ size: 'name', className: 'w-full sm:w-auto' })}>
            {redeem.createAccount}
          </Link>
          <Link href={accountHref('login', code)} className="py-1 text-body text-accent underline underline-offset-4 hover:text-accent-hover">
            {redeem.haveAccount}
          </Link>
        </div>
      </BookStage>
    </Frame>
  )
}

function Frame({ home, children }: { home: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface-app">
      <PublicHeader homeLabel={home} />
      <main className="flex flex-1 items-start justify-center px-4 pt-8 pb-10 sm:items-center sm:px-6 sm:pt-6">{children}</main>
    </div>
  )
}
