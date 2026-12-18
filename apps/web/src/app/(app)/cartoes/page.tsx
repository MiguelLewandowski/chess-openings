import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { GameMistakeOverview, ReviewCardKind, ReviewDeckCourse, SafetyOverview } from '@chess-openings/domain'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { MarginLabel } from '@/components/notebook'
import { buttonClasses } from '@/components/ui'
import { apiClient, type DueReview } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { formatNextReview } from '@/lib/profile'
import { REVIEWED_TODAY_COOKIE, parseReviewedToday, reviewSession } from '@/lib/review-session'
import { reviewHref, reviewMinutes } from '@/lib/today-plan'
import { courseName } from '@/lib/course-name'
import { deckHeadline, type DeckHeadline } from '@/lib/review-deck-view'
import { getI18n } from '@/i18n/server'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.cards.meta.title }
}

const KINDS: ReviewCardKind[] = ['LINE', 'CRITICAL', 'TRAP']

// The deck: how many cards are due today (the same session the badge and the plan count), the
// way in, and every card by course and kind. The student's other decks (their own mistakes, the
// pieces in danger) sit in the margin, so every card of the app is listed in one place.
export default async function CardsPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/cartoes'))
  const { t: messages, locale } = await getI18n()
  const t = messages.cards

  const [deck, due, mistakes, safety, cookieStore] = await Promise.all([
    apiClient.progress.deck(session.apiToken),
    apiClient.progress.dueReviews(session.apiToken),
    apiClient.mistakes.overview(session.apiToken).catch((): GameMistakeOverview | null => null),
    apiClient.safety.overview(session.apiToken).catch((): SafetyOverview | null => null),
    cookies(),
  ])
  const reviewed = parseReviewedToday(cookieStore.get(REVIEWED_TODAY_COOKIE)?.value, session.userId)
  const today = reviewSession(due.length, reviewed.length)

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle>{t.heading}</PageTitle>
      </PageHeader>
      <PageBody className="mx-auto w-full max-w-[1180px]">
        <div className="grid grid-cols-1 gap-x-12 gap-y-10 @4xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <TodayBlock headline={deckHeadline(deck.total, today, deck.nextReview)} total={deck.total} due={due} locale={locale} t={t} />
            {deck.courses.length > 0 && <Courses courses={deck.courses} due={due} locale={locale} t={t} />}
          </div>
          <aside
            aria-labelledby="outros-baralhos"
            className="min-w-0 flex flex-col gap-8 @4xl:border-l @4xl:border-dashed @4xl:border-ink-300 @4xl:pl-8"
          >
            <h2 id="outros-baralhos" className="sr-only">{t.otherDecks}</h2>
            <OtherDeck
              id="baralho-erros"
              title={messages.mistakes.entry.title}
              detail={messages.mistakes.entry.detail}
              due={mistakes?.due ?? 0}
              dueText={messages.mistakes.entry.due}
              href="/treino/erros"
              action={messages.mistakes.entry.action}
              locale={locale}
            />
            <OtherDeck
              id="baralho-seguranca"
              title={messages.safety.entry.title}
              detail={messages.safety.entry.detail}
              due={safety?.due ?? 0}
              dueText={messages.safety.entry.due}
              href="/treino/seguranca"
              action={messages.safety.entry.action}
              locale={locale}
            />
          </aside>
        </div>
      </PageBody>
    </div>
  )
}

type T = Messages['cards']

function TodayBlock({ headline, total, due, locale, t }: { headline: DeckHeadline; total: number; due: DueReview[]; locale: Locale; t: T }) {
  if (headline.kind === 'empty') {
    return (
      <section aria-labelledby="cartoes-hoje" className="max-w-[60ch]">
        <h2 id="cartoes-hoje" className="font-display font-medium text-[32px] sm:text-[40px] leading-tight text-ink-900">{t.empty.title}</h2>
        <p className="mt-2 text-[18px] leading-relaxed text-ink-700">{t.empty.body}</p>
        <Link href="/openings" className={buttonClasses({ size: 'lg', className: 'mt-5 w-full sm:w-auto' })}>
          {t.empty.action}
        </Link>
      </section>
    )
  }
  const title =
    headline.kind === 'today' ? plural(locale, headline.size, t.today) : headline.kind === 'session-done' ? t.sessionDone : t.nothingDue
  const detail =
    headline.kind === 'today'
      ? [format(t.minutes, { minutes: formatNumber(locale, reviewMinutes(headline.size)) }), headline.later > 0 ? plural(locale, headline.later, t.later) : null]
          .filter(Boolean)
          .join(' · ')
      : headline.kind === 'session-done'
        ? plural(locale, headline.later, t.laterTomorrow)
        : headline.nextReview
          ? format(t.next, { when: formatNextReview(headline.nextReview, locale) })
          : null
  return (
    <section aria-labelledby="cartoes-hoje">
      <h2 id="cartoes-hoje" className="font-display font-medium text-[32px] sm:text-[40px] leading-tight text-ink-900">
        {title}
      </h2>
      {detail && <p className="mt-2 text-[18px] text-ink-700">{detail}</p>}
      <p className="mt-1 text-[17px] text-ink-600">{plural(locale, total, t.inDeck)}</p>
      {headline.kind === 'today' && due[0] && (
        <Link href={reviewHref(due[0])} className={buttonClasses({ size: 'lg', className: 'mt-5 w-full sm:w-auto' })}>
          {t.reviewNow}
        </Link>
      )}
      <p className="mt-6 max-w-[60ch] text-[17px] leading-relaxed text-ink-600">{t.intro}</p>
    </section>
  )
}

function Courses({ courses, due, locale, t }: { courses: ReviewDeckCourse[]; due: DueReview[]; locale: Locale; t: T }) {
  return (
    <section aria-labelledby="por-curso" className="mt-12">
      <h2 id="por-curso" className="font-display font-medium text-[28px] text-ink-900">{t.byCourse}</h2>
      <ul className="mt-4 flex flex-col gap-3">
        {courses.map((course) => {
          const first = due.find((review) => review.exercise.lesson.opening.slug === course.slug)
          const kinds = KINDS.filter((kind) => course.kinds[kind].total > 0)
          return (
            <li
              key={course.slug}
              lang={course.language}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-[6px] border border-border-subtle bg-surface-card px-4 py-3"
            >
              <span className="min-w-0">
                <span className="block text-[18px] font-semibold text-ink-900">{courseName(course.name)}</span>
                <span className="block text-[16px] text-ink-600">
                  {kinds.map((kind, index) => (
                    <span key={kind} className="whitespace-nowrap">
                      {index > 0 && ' · '}
                      {t.kinds[kind]} {formatNumber(locale, course.kinds[kind].total)}
                    </span>
                  ))}
                </span>
              </span>
              <span className="flex flex-col items-end gap-1 text-right">
                <span className={course.due > 0 ? 'text-[17px] font-semibold text-ink-900 tabular-nums' : 'text-[17px] text-ink-600'}>
                  {course.due > 0 ? plural(locale, course.due, t.courseDue) : t.courseUpToDate}
                </span>
                {course.due > 0 && first && (
                  <Link href={reviewHref(first)} className="text-[16px] font-semibold text-accent underline-offset-4 hover:underline">
                    {t.review}
                  </Link>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function OtherDeck(props: {
  id: string
  title: string
  detail: string
  due: number
  dueText: { one: string; other: string }
  href: string
  action: string
  locale: Locale
}) {
  return (
    <section aria-labelledby={props.id}>
      <MarginLabel id={props.id}>{props.title}</MarginLabel>
      <p className="mt-2 text-[17px] leading-relaxed text-ink-700">{props.detail}</p>
      {props.due > 0 && <p className="mt-1 text-[17px] font-semibold text-ink-900">{plural(props.locale, props.due, props.dueText)}</p>}
      <Link href={props.href} className={buttonClasses({ variant: 'secondary', size: 'md', className: 'mt-3 w-full' })}>
        {props.action}
      </Link>
    </section>
  )
}
