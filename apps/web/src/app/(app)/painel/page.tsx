import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { REMINDER_TIME_ZONE, type ContinueLesson, type Notebook, type StudyDayReport, type UserProfile } from '@chess-openings/domain'
import { DoneForToday } from '@/components/habit/DoneForToday'
import { apiClient, type DueReview } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { daysOffBefore, reviewHref, todayPage } from '@/lib/today-plan'
import { todayWords, type TodayWords } from '@/lib/today-words'
import { REVIEWED_TODAY_COOKIE, parseReviewedToday } from '@/lib/review-session'
import { DAY_DONE_COOKIE, sawDayDone } from '@/lib/day-done'
import { cn } from '@/lib/cn'
import { courseName } from '@/lib/course-name'
import { MoveText } from '@/components/chess/MoveText'
import { PawnBoard, buttonClasses } from '@/components/ui'
import { NotebookSheet, Tally } from '@/components/notebook'
import { TrailQuestion, TrailToday } from '@/components/trail/TrailCards'
import { KNOWS_MOVES_COOKIE, dashboardTrailEntry, deskOptions, knowsTheMoves, trailOptions } from '@/lib/trail'
import { getI18n } from '@/i18n/server'
import { format, formatDate, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.today.meta.title }
}

const NO_DAY: StudyDayReport = { walks: [], backTomorrow: 0 }

// The entry screen after login: the student's notebook open on today's page. One sentence says
// what the day has, one button starts it; under them, the board of the notebook on the desk and
// the study days. Nothing else: the other notebooks live in the library.
export default async function TodayPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/painel'))
  const { t, locale } = await getI18n()

  const cookieStore = await cookies()
  const [profile, due, notebooks, day, trail] = await Promise.all([
    apiClient.progress.profile(session.apiToken, deskOptions(cookieStore, session.userId, locale)),
    apiClient.progress.dueReviews(session.apiToken),
    // The picture and the day's account: without them the sentence and the button still stand.
    apiClient.progress.notebooks(session.apiToken).catch(() => []),
    apiClient.progress.day(session.apiToken).catch(() => NO_DAY),
    apiClient.trail.progress(session.apiToken, trailOptions(cookieStore, session.userId)).catch(() => null),
  ])
  // A Server Component renders once per request: reading the clock here is deterministic.
  const now = new Date()
  const page = todayPage({
    streak: profile.streak,
    bestStreak: profile.bestStreak,
    lastStudyDate: profile.lastStudyDate,
    scheduledReviews: profile.reviews.scheduled,
    continueLesson: profile.continueLesson,
    notebooks,
    due,
    reviewedToday: parseReviewedToday(cookieStore.get(REVIEWED_TODAY_COOKIE)?.value, session.userId).length,
    now,
  })
  const words = todayWords(t.today, locale, page, { dueNow: due.length, backTomorrow: day.backTomorrow, nextReview: profile.reviews.nextReview }, now)
  // A book already opened is an answer too: this student is not asked whether they know the moves.
  const choseBook = page.kind === 'first' && page.lesson?.hasProgress === true
  const trailEntry = dashboardTrailEntry({
    // Answered "I already know how the pieces move": no question and no trail.
    knowsMoves: knowsTheMoves(cookieStore.get(KNOWS_MOVES_COOKIE)?.value, session.userId),
    firstVisit: page.kind === 'first' && !choseBook,
    trail,
  })
  const notebook = await deskNotebook(page.kind === 'first', notebooks, profile.continueLesson, session.apiToken)
  // On the trail and with no opening studied: the phase takes the place of the board.
  const onlyTrail = trailEntry === 'card' && trail && notebooks.length === 0 && due.length === 0

  return (
    // Clipped sideways: on a phone the date stamp lands larger than its place and would widen the page.
    <div className="flex-1 overflow-x-clip px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <NotebookSheet className="mx-auto max-w-[1180px] lg:min-h-[calc(100dvh-4rem)]">
        <p className="nb-ink text-[20px] sm:text-[22px] leading-9 first-letter:uppercase">
          {formatDate(locale, now, { weekday: 'long', day: 'numeric', month: 'long', timeZone: REMINDER_TIME_ZONE })}
        </p>
        {trailEntry === 'question' ? (
          <TrailQuestion userId={session.userId} t={t.trail} />
        ) : onlyTrail ? (
          <>
            <TrailToday trail={trail} locale={locale} t={t.trail} words={t.today.trail} />
            <StudyDays profile={profile} now={now} locale={locale} t={t.today.days} className="mt-9" />
          </>
        ) : (
          <>
            <Headline words={words} />
            <div className="board-room mt-7 flex flex-wrap items-start gap-x-8 gap-y-7">
              {page.kind === 'done' && day.walks.length > 0 ? (
                <DoneForToday walks={day.walks} userId={session.userId} seen={sawDayDone(cookieStore.get(DAY_DONE_COOKIE)?.value, session.userId, now)} />
              ) : (
                notebook && (
                  <DeskBoard notebook={notebook} due={due} current={profile.continueLesson} t={t} locale={locale}>
                    <StudyDays profile={profile} now={now} locale={locale} t={t.today.days} className="mt-6" />
                  </DeskBoard>
                )
              )}
              {((page.kind === 'done' && day.walks.length > 0) || !notebook) && <StudyDays profile={profile} now={now} locale={locale} t={t.today.days} />}
            </div>
          </>
        )}
        {/* Two other ways in, for who has not started: a line at the foot, never a task. */}
        {page.kind === 'first' && !onlyTrail && (
          <p className="nb-clear mt-5 flex w-fit flex-wrap gap-x-6 gap-y-1 text-caption">
            <Link href="/quiz" className="link-pen">{t.today.first.quiz}</Link>
            <Link href="/diagnostico" className="link-pen">{t.today.first.diagnosis}</Link>
          </p>
        )}
      </NotebookSheet>
    </div>
  )
}

// The board of the book on the desk (the same choice as the library's): the notebook of the next
// lesson, or the first one open. On a first visit it is the suggested book, every pawn at home.
async function deskNotebook(firstVisit: boolean, notebooks: Notebook[], lesson: ContinueLesson | null, token: string): Promise<Notebook | null> {
  const onDesk = notebooks.find((n) => n.slug === lesson?.openingSlug) ?? notebooks[0]
  if (onDesk || !firstVisit || !lesson) return onDesk ?? null
  return apiClient.openings.findBySlug(lesson.openingSlug, token).then((opening) => opening?.notebook ?? null, () => null)
}

function Headline({ words }: { words: TodayWords }) {
  const { title, detail, detailLanguage, note, action } = words
  return (
    <>
      <h1 className="font-display font-medium text-[34px] sm:text-[46px] leading-[1.12] tracking-[-0.015em] text-ink-900 text-balance">{title}</h1>
      {detail && (
        <p className="mt-1.5 max-w-[780px] text-pretty text-[19px] sm:text-[21px] leading-snug text-ink-700">
          {detailLanguage ? <MoveText text={detail} language={detailLanguage} /> : detail}
        </p>
      )}
      {action && (
        <p className="mt-5 flex flex-col gap-x-6 gap-y-2 sm:flex-row sm:items-center">
          <Link href={action.href} className={buttonClasses({ size: 'lg', variant: action.quiet ? 'secondary' : 'primary', className: cn('w-full sm:w-auto sm:min-w-[260px]', action.quiet && 'not-hover:bg-paper!') })}>
            {action.label}
          </Link>
          {note && <span className="text-center text-body text-ink-600">{note}</span>}
        </p>
      )}
    </>
  )
}

function DeskBoard({ notebook, due, current, t, locale, children }: { notebook: Notebook; due: DueReview[]; current: ContinueLesson | null; t: Messages; locale: Locale; children: React.ReactNode }) {
  const course = `/openings/${notebook.slug}`
  const next = current?.openingSlug === notebook.slug ? current : null
  const reviews = new Map(due.filter((d) => d.exercise.cardKind === null).map((d) => [d.exercise.lesson.id, reviewHref(d)]))
  const { queens, onTheWay } = notebook.count
  const counts = [
    queens > 0 ? plural(locale, queens, t.pawn.count.queens) : null,
    onTheWay > 0 ? format(t.pawn.count.onTheWay, { count: formatNumber(locale, onTheWay) }) : null,
  ].filter((line) => line !== null)
  return (
    <>
      <PawnBoard
        notebook={{ ...notebook, name: courseName(notebook.name) }}
        t={t.pawn}
        locale={locale}
        current={next?.lessonOrder}
        // A line that came back opens as a review; a lesson still locked leads to the index.
        href={(pawn) => reviews.get(pawn.lessonId) ?? (pawn.rank > 2 || pawn.lessonId === next?.lessonId ? `/lessons/${pawn.lessonId}` : course)}
        className="min-w-0"
      />
      <div className="nb-clear min-w-[150px] max-w-[260px] flex-1 basis-[150px]">
        <h2 lang={notebook.language} className="font-display text-[21px] font-semibold leading-snug text-ink-900">
          <Link href={course} className="hover:text-accent">{courseName(notebook.name)}</Link>
        </h2>
        {(counts.length > 0 ? counts : [plural(locale, notebook.pawns.length, t.today.board.lessons)]).map((line) => (
          <p key={line} className="text-body leading-7 text-ink-700">{line}</p>
        ))}
        {children}
      </div>
    </>
  )
}

// The study days in tally strokes. A day off is told, never charged; a run that ended leaves the
// best one written.
function StudyDays({ profile, now, locale, t, className }: { profile: UserProfile; now: Date; locale: Locale; t: Messages['today']['days']; className?: string }) {
  const { streak, bestStreak, lastStudyDate } = profile
  if (bestStreak === 0) return null
  if (streak === 0) return <p className={className}><span className="nb-ink text-[18px]">{plural(locale, bestStreak, t.best)}</span></p>
  const off = daysOffBefore(streak, lastStudyDate, now)
  const label = plural(locale, streak, t.count)
  return (
    <div className={cn('nb-clear w-fit', className)}>
      <Tally count={streak} label={label} more={(hidden) => `+${formatNumber(locale, hidden)}`} />
      <p aria-hidden className="nb-ink mt-1 text-[18px] leading-7">{label}</p>
      {off > 0 && <p className="text-caption text-ink-600">{plural(locale, off, t.off)}</p>}
    </div>
  )
}
