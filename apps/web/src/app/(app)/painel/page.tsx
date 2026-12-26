import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { ContinueLesson, Notebook, StudyDayReport, UserProfile } from '@chess-openings/domain'
import { DoneForToday } from '@/components/habit/DoneForToday'
import { apiClient, type DueReview } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { daysOffBefore, deskBook, reviewHref, todayPage } from '@/lib/today-plan'
import { todayWords, type TodayWords } from '@/lib/today-words'
import { REVIEWED_TODAY_COOKIE, parseReviewedToday } from '@/lib/review-session'
import { DAY_DONE_COOKIE, sawDayDone } from '@/lib/day-done'
import { cn } from '@/lib/cn'
import { courseName } from '@/lib/course-name'
import { MoveText } from '@/components/chess/MoveText'
import { PawnBoard, buttonClasses } from '@/components/ui'
import { NotebookSheet, RULED_SHEET, SheetAction, SheetTitle, Tally } from '@/components/notebook'
import { TrailQuestion, TrailToday } from '@/components/trail/TrailCards'
import { dashboardTrailEntry, deskOptions, trailAnswers, trailOptions } from '@/lib/trail'
import { getI18n } from '@/i18n/server'
import { format, formatNumber, plural } from '@/i18n/format'
import { studyDayTitle } from '@/lib/study-date'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.today.meta.title }
}

const NO_DAY: StudyDayReport = { walks: [], backTomorrow: 0, ownMoves: { due: 0, next: null } }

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
  // An API one deploy behind does not send them.
  const ownMoves = day.ownMoves ?? NO_DAY.ownMoves
  const page = todayPage({
    streak: profile.streak,
    bestStreak: profile.bestStreak,
    lastStudyDate: profile.lastStudyDate,
    scheduledReviews: profile.reviews.scheduled,
    continueLesson: profile.continueLesson,
    notebooks,
    due,
    ownMovesDue: ownMoves.due,
    reviewedToday: parseReviewedToday(cookieStore.get(REVIEWED_TODAY_COOKIE)?.value, session.userId).length,
    now,
  })
  const words = todayWords(t.today, locale, page, { dueNow: due.length + ownMoves.due, backTomorrow: day.backTomorrow, nextReview: earliest(profile.reviews.nextReview, ownMoves.next) }, now)
  // A book already opened, or a move already chosen, is an answer too: this student is not asked
  // whether they know the moves.
  const choseBook = page.kind === 'first' && (page.lesson?.hasProgress === true || ownMoves.next !== null)
  const trailEntry = dashboardTrailEntry({
    ...trailAnswers(cookieStore, session.userId),
    firstVisit: page.kind === 'first' && !choseBook,
    trail,
  })
  const notebook = deskBook(notebooks, page, profile.continueLesson?.openingSlug) ?? (page.kind === 'first' ? await suggestedNotebook(profile.continueLesson, session.apiToken) : null)
  // On the trail and with no opening studied: the phase takes the place of the board.
  const onlyTrail = trailEntry === 'card' && trail && notebooks.length === 0 && due.length === 0 && ownMoves.due === 0

  return (
    // Clipped sideways: on a phone the date stamp lands larger than its place and would widen the page.
    <main className="flex-1 overflow-x-clip px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <NotebookSheet className={cn('mx-auto max-w-[1180px] max-sm:pb-1 lg:min-h-[calc(100dvh-4rem)]', RULED_SHEET)}>
        <p className="nb-ink text-[20px] leading-9 first-letter:uppercase">
          {studyDayTitle(locale, now)}
        </p>
        {trailEntry === 'question' ? (
          <TrailQuestion userId={session.userId} t={t.trail} />
        ) : onlyTrail ? (
          <>
            <TrailToday trail={trail} locale={locale} messages={t} />
            <StudyDays profile={profile} now={now} locale={locale} t={t.today.days} className="mt-9" />
          </>
        ) : (
          <>
            <Headline words={words} />
            <div className="board-room @container flex flex-wrap items-start gap-x-8 gap-y-7 max-sm:gap-y-0">
              {page.kind === 'done' && day.walks.length > 0 ? (
                <DoneForToday walks={day.walks} userId={session.userId} seen={sawDayDone(cookieStore.get(DAY_DONE_COOKIE)?.value, session.userId, now)} />
              ) : (
                notebook && (
                  <DeskBoard notebook={notebook} due={due} current={profile.continueLesson} t={t} locale={locale}>
                    <StudyDays profile={profile} now={now} locale={locale} t={t.today.days} className="sm:mt-9" />
                  </DeskBoard>
                )
              )}
              {((page.kind === 'done' && day.walks.length > 0) || !notebook) && <StudyDays profile={profile} now={now} locale={locale} t={t.today.days} />}
            </div>
          </>
        )}
        {/* Never a task: while something waits for today, only the menu leads to the student's own games. */}
        {!onlyTrail && trailEntry !== 'question' && (page.kind === 'first' || page.kind === 'done' || page.kind === 'free') && (
          <p className="nb-clear mt-5 flex w-fit flex-wrap items-baseline gap-x-6 gap-y-1 text-body leading-9">
            <span>
              {t.today.games.ask} <Link href="/diagnostico" className="link-pen font-semibold">{t.today.games.link}</Link>
            </span>
            {page.kind === 'first' && <Link href="/quiz" className="link-pen">{t.today.first.quiz}</Link>}
          </p>
        )}
      </NotebookSheet>
    </main>
  )
}

const earliest = (a: string | null, b: string | null) => (a && b ? (Date.parse(a) < Date.parse(b) ? a : b) : (a ?? b))

// On a first visit no book is open yet: the board is the suggested one's, every pawn at home.
async function suggestedNotebook(lesson: ContinueLesson | null, token: string): Promise<Notebook | null> {
  if (!lesson) return null
  return apiClient.openings.findBySlug(lesson.openingSlug, token).then((opening) => opening?.notebook ?? null, () => null)
}

function Headline({ words }: { words: TodayWords }) {
  const { title, detail, detailLanguage, note, action } = words
  return (
    <>
      <SheetTitle>{title}</SheetTitle>
      {detail && (
        <p className="max-w-[780px] text-pretty text-[19px] sm:text-[20px] leading-9 text-ink-700">
          {detailLanguage ? <MoveText text={detail} language={detailLanguage} /> : detail}
        </p>
      )}
      {action && (
        <SheetAction>
          <Link href={action.href} className={buttonClasses({ size: 'lg', variant: action.quiet ? 'secondary' : 'primary', className: cn('w-full sm:w-auto sm:min-w-[260px]', action.quiet && 'not-hover:bg-paper!') })}>
            {action.label}
          </Link>
          {note && <span className="text-center text-body leading-9 text-ink-600">{note}</span>}
        </SheetAction>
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
        onRules
        className="nb-clear min-w-0 max-sm:shadow-none"
      />
      {/* On a phone the board above takes whole lines, so these words are written on the rules. */}
      <div className="nb-clear min-w-[150px] flex-1 basis-[150px] max-sm:basis-full max-sm:bg-transparent max-sm:shadow-none sm:max-w-[260px]">
        <h2 lang={notebook.language} className="font-display text-[20px] font-semibold leading-9 text-ink-900">
          <Link href={course} className="hover:text-accent">{courseName(notebook.name)}</Link>
        </h2>
        <div className="max-sm:flex max-sm:flex-wrap max-sm:gap-x-5">
          {(counts.length > 0 ? counts : [plural(locale, notebook.pawns.length, t.today.board.lessons)]).map((line) => (
            <p key={line} className="text-body leading-9 text-ink-700">{line}</p>
          ))}
        </div>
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
  if (streak === 0) return <p className={className}><span className="nb-ink text-[18px] leading-9">{plural(locale, bestStreak, t.best)}</span></p>
  const off = daysOffBefore(streak, lastStudyDate, now)
  const label = plural(locale, streak, t.count)
  return (
    <div className={cn('nb-clear w-fit max-sm:flex max-sm:flex-wrap max-sm:gap-x-3 max-sm:bg-transparent max-sm:shadow-none', className)}>
      <Tally count={streak} label={label} more={(hidden) => `+${formatNumber(locale, hidden)}`} />
      <p aria-hidden className="nb-ink text-[18px] leading-9">{label}</p>
      {off > 0 && <p className="text-caption leading-9 text-ink-600 max-sm:w-full">{plural(locale, off, t.off)}</p>}
    </div>
  )
}
