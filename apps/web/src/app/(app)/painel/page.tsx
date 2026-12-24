import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { DAILY_GOAL_OPTIONS, REMINDER_TIME_ZONE, practiceXp, type OpeningProgress, type UserProfile } from '@chess-openings/domain'
import { setDailyGoalAction } from '@/app/actions/progress.actions'
import { GoalRing } from '@/components/habit/GoalRing'
import { PomodoroCard } from '@/components/habit/Pomodoro'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { formatNextReview, percent, streakStatus } from '@/lib/profile'
import { buildTodayPlan, notebooksInProgress, type PlanItem } from '@/lib/today-plan'
import { lessonTitleParts } from '@/lib/lesson-title'
import { REVIEWED_TODAY_COOKIE, parseReviewedToday } from '@/lib/review-session'
import { courseName } from '@/lib/course-name'
import { clothFor } from '@/lib/bookshelf'
import { cn } from '@/lib/cn'
import { MoveText } from '@/components/chess/MoveText'
import { buttonClasses } from '@/components/ui'
import { CheckBox, ClothTab, MarginLabel, NotebookSheet, PencilProgress, Tally } from '@/components/notebook'
import { TrailQuestion, TrailTodayCard } from '@/components/trail/TrailCards'
import { KNOWS_MOVES_COOKIE, TRAIL_PATH, dashboardTrailEntry, knowsTheMoves, trailOptions } from '@/lib/trail'
import { getI18n } from '@/i18n/server'
import { format, formatDate, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type T = Messages['today']

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.today.meta.title }
}

// The entry screen after login: the student's notebook open on today's page. One main action
// (the first pending task), the rest secondary; settings live on the profile.
export default async function TodayPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/painel'))
  const { t: messages, locale } = await getI18n()
  const t = messages.today

  const cookieStore = await cookies()
  const [profile, due, daily, trail] = await Promise.all([
    apiClient.progress.profile(session.apiToken),
    apiClient.progress.dueReviews(session.apiToken),
    // A side task: without it (an empty puzzle table, an API hiccup) the plan stays as it is.
    apiClient.puzzles.daily(session.apiToken).catch(() => null),
    // Also a side task: without the trail the dashboard keeps only its link to it.
    apiClient.trail.progress(session.apiToken, trailOptions(cookieStore, session.userId)).catch(() => null),
  ])
  const reviewedToday = parseReviewedToday(cookieStore.get(REVIEWED_TODAY_COOKIE)?.value, session.userId)
  // Answered "I already know how the pieces move": no question and no trail card, only the link.
  const knowsMoves = knowsTheMoves(cookieStore.get(KNOWS_MOVES_COOKIE)?.value, session.userId)
  // A Server Component renders once per request: reading the clock here is deterministic.
  const now = new Date()

  const plan = buildTodayPlan({
    streak: profile.streak,
    lastStudyDate: profile.lastStudyDate,
    scheduledReviews: profile.reviews.scheduled,
    styleArchetype: profile.styleArchetype,
    continueLesson: profile.continueLesson,
    due,
    reviewedToday: reviewedToday.length,
    now,
  })
  const firstVisit = plan.stage === 'first-visit'
  const trailEntry = dashboardTrailEntry({ knowsMoves, firstVisit, trail })
  // On a first visit the next lesson is only a suggestion: no notebook is open yet.
  const notebooks = notebooksInProgress(profile.openings, firstVisit ? null : (profile.continueLesson?.openingSlug ?? null))

  return (
    <div className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <NotebookSheet className="mx-auto max-w-[1180px]">
        <div className="grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_300px] lg:grid-rows-[auto_1fr]">
          <section aria-labelledby="plano-de-hoje" className="min-w-0 lg:col-start-1 lg:row-start-1">
            <p className="nb-ink text-[20px] sm:text-[22px] leading-9 first-letter:uppercase">
              {formatDate(locale, now, { weekday: 'long', day: 'numeric', month: 'long', timeZone: REMINDER_TIME_ZONE })}
            </p>
            <h1 id="plano-de-hoje" className="font-display font-medium text-[40px] sm:text-[54px] leading-[1.1] tracking-[-0.02em] text-ink-900">
              {t.heading}
            </h1>
            <ul aria-label={t.planLabel} className="mt-6 sm:mt-8">
              {plan.items.map((item, index) => (
                <PlanRow key={item.kind} item={item} primary={index === 0 && !item.done} profile={profile} locale={locale} t={t} />
              ))}
              {daily && <DailyPuzzleRow done={daily.result !== null} t={messages.puzzle.today} doneLabel={t.doneLabel} />}
            </ul>
            {/* The beginner trail: on a first visit, the one question (knows how to move the
                pieces?); for a beginner on it, where they are and the next step; for everyone
                else a discreet line, so the trail is never out of reach. */}
            {trailEntry === 'question' && <TrailQuestion userId={session.userId} t={messages.trail} />}
            {trailEntry === 'card' && trail && <TrailTodayCard trail={trail} locale={locale} t={messages.trail} />}
            {trailEntry === 'link' && (
              <Link href={TRAIL_PATH} className="inline-block mt-4 text-caption font-semibold text-accent hover:underline underline-offset-4">
                {messages.trail.dashboardLink} →
              </Link>
            )}
          </section>


          {/* On a phone the notebooks come before the margin notes; from lg the margin is a column. */}
          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            <Notebooks notebooks={notebooks} locale={locale} t={t} />
          </div>

          <aside
            aria-label={t.margin.title}
            className="min-w-0 border-t border-dashed border-ink-300 pt-6 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:border-t-0 lg:border-l lg:pt-1 lg:pl-8"
          >
            {/* The plan holds the reviews (the hardest one included) and the menu holds the timer:
                the margin keeps the goal, the streak and the stamps. The timer's length choice is
                a rare setting, folded away. */}
            <GoalNote profile={profile} locale={locale} h={messages.habit} />
            <StreakNote profile={profile} now={now} locale={locale} t={t} h={messages.habit} />
            <AchievementsNote profile={profile} locale={locale} h={messages.habit} />
            <details className="group/foco mt-8">
              <summary className="flex cursor-pointer list-none items-center gap-1.5">
                <span className="nb-label">{messages.habit.pomodoro.title}</span>
                <ChevronDown aria-hidden className="h-4 w-4 text-ink-500 transition-transform group-open/foco:rotate-180" />
              </summary>
              <div className="mt-2">
                <PomodoroCard pomodorosToday={profile.today.pomodorosToday} />
              </div>
            </details>
          </aside>
        </div>
      </NotebookSheet>
    </div>
  )
}

function PlanRow({ item, primary, profile, locale, t }: { item: PlanItem; primary: boolean; profile: UserProfile; locale: Locale; t: T }) {
  const content = planContent(item, profile, locale, t)
  return (
    <li className="grid grid-cols-[36px_minmax(0,1fr)] sm:grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 py-3 sm:min-h-[72px]">
      <CheckBox done={item.done} />
      <div className="min-w-0">
        <p className={cn('font-display font-medium text-[21px] sm:text-[25px] leading-[1.25] text-ink-900', item.done && 'nb-done')}>
          {content.title}
          {item.done && <span className="sr-only"> ({t.doneLabel})</span>}
        </p>
        {content.detail && <p className={cn('text-caption text-ink-600 mt-0.5', item.done && 'text-ink-500')}>{content.detail}</p>}
      </div>
      {content.href && content.action && (
        <Link
          href={content.href}
          className={cn(
            'col-span-2 sm:col-span-1 justify-self-stretch sm:justify-self-end',
            primary ? buttonClasses({ size: 'lg' }) : 'justify-self-start sm:justify-self-end px-1 text-caption font-semibold text-accent hover:underline underline-offset-4',
          )}
        >
          {content.action}
        </Link>
      )}
    </li>
  )
}

// The puzzle of the day closes the plan, never first: the lesson and the reviews come before it.
function DailyPuzzleRow({ done, t, doneLabel }: { done: boolean; t: Messages['puzzle']['today']; doneLabel: string }) {
  return (
    <li className="grid grid-cols-[36px_minmax(0,1fr)] sm:grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 py-3 sm:min-h-[72px]">
      <CheckBox done={done} />
      <div className="min-w-0">
        <p className={cn('font-display font-medium text-[21px] sm:text-[25px] leading-[1.25] text-ink-900', done && 'nb-done')}>
          {done ? t.done : t.title}
          {done && <span className="sr-only"> ({doneLabel})</span>}
        </p>
      </div>
      {!done && (
        <Link
          href="/treino/jogar?modo=diario"
          className="col-span-2 sm:col-span-1 justify-self-start sm:justify-self-end px-1 text-caption font-semibold text-accent hover:underline underline-offset-4"
        >
          {t.action}
        </Link>
      )}
    </li>
  )
}

interface PlanContent {
  title: React.ReactNode
  detail?: React.ReactNode
  href?: string
  action?: string
}

function planContent(item: PlanItem, profile: UserProfile, locale: Locale, t: T): PlanContent {
  switch (item.kind) {
    case 'review':
      return {
        // "Revisar 20 de 176" when the backlog is bigger than the day's session.
        title: item.later > 0
          ? format(t.review.titleOf, { count: formatNumber(locale, item.count), total: formatNumber(locale, item.total) })
          : plural(locale, item.count, t.review.title),
        detail: [
          format(t.review.minutes, { minutes: formatNumber(locale, item.minutes) }),
          item.courses.map((c) => format(t.review.fromCourse, { count: formatNumber(locale, c.count), course: courseName(c.name) })).join(', '),
          item.later > 0 ? plural(locale, item.later, t.review.later) : null,
        ].filter(Boolean).join(' · '),
        href: item.href,
        action: t.review.action,
      }
    case 'lesson': {
      const { lesson } = item
      const parts = lessonTitleParts(lesson.lessonTitle, lesson.openingName)
      const firstBook = profile.lastStudyDate === null && !lesson.hasProgress
      const verb = firstBook ? t.lesson.first : lesson.hasProgress ? t.lesson.continue : lesson.remainingLessons === 0 ? t.lesson.again : t.lesson.next
      return {
        title: verb,
        detail: (
          <>
            {/* The lesson name may carry moves: they follow the student's notation choice. */}
            <MoveText text={format(t.lesson.detail, { lesson: parts.name, course: courseName(lesson.openingName) })} language={lesson.openingLanguage} />
            {/* "Up to 15 XP" is what a new line pays: a lesson already done comes back as a review, worth less. */}
            {!firstBook && verb !== t.lesson.again && <> · {format(t.lesson.xp, { xp: formatNumber(locale, practiceXp(5)) })}</>}
          </>
        ),
        href: item.href,
        action: firstBook ? t.lesson.firstAction : t.lesson.action,
      }
    }
    case 'quiz':
      return { title: t.quiz.title, detail: t.quiz.detail, href: item.href, action: t.quiz.action }
    case 'diagnosis':
      return { title: t.diagnosis.title, detail: t.diagnosis.detail, href: item.href, action: t.diagnosis.action }
    case 'library':
      return { title: t.library.title, detail: t.library.detail, href: item.href, action: t.library.action }
    case 'reviews-done':
      // Today's session is done but older lines are still due: they wait, without guilt.
      if (item.later > 0) return { title: t.reviewsDone.today, detail: plural(locale, item.later, t.reviewsDone.later) }
      return {
        title: t.reviewsDone.title,
        detail: profile.reviews.nextReview
          ? format(t.reviewsDone.next, { when: formatNextReview(profile.reviews.nextReview, locale) })
          : undefined,
      }
    case 'studied-today':
      return { title: t.studiedToday.title, detail: t.studiedToday.detail }
  }
}

type H = Messages['habit']

// The day's goal: a ring that closes as the XP comes in, and the choice of goal behind a
// disclosure (a plain form, so it works before the page is interactive).
function GoalNote({ profile, locale, h }: { profile: UserProfile; locale: Locale; h: H }) {
  const { dailyGoal, goalChosen } = profile.today
  const label = format(h.goal.ring, { xp: formatNumber(locale, dailyGoal.xp), goal: formatNumber(locale, dailyGoal.goal) })

  return (
    <section aria-labelledby="meta-do-dia" className="mt-1 mb-6">
      <div className="flex items-center gap-4">
        <GoalRing ratio={dailyGoal.ratio} size={64} stroke={6} label={label}>
          <span className={cn('font-display font-semibold text-[17px] tabular-nums', dailyGoal.reached ? 'text-reward-strong' : 'text-ink-900')}>
            {formatNumber(locale, dailyGoal.xp)}
          </span>
        </GoalRing>
        <div className="min-w-0">
          <h2 id="meta-do-dia" className="nb-ink text-[19px] leading-8">{h.goal.title}</h2>
          <p className={cn('text-caption font-semibold tabular-nums', dailyGoal.reached ? 'text-reward-strong' : 'text-ink-900')}>
            {format(dailyGoal.reached ? h.goal.over : h.goal.progress, { xp: formatNumber(locale, dailyGoal.xp), goal: formatNumber(locale, dailyGoal.goal) })}
          </p>
          {dailyGoal.reached && <p className="text-caption text-ink-600">{h.goal.reached}</p>}
        </div>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer list-none text-caption font-semibold text-accent hover:underline underline-offset-4">
          {goalChosen ? h.goal.change : h.goal.choose}
        </summary>
        <form action={setDailyGoalAction} className="mt-2 grid grid-cols-2 gap-2">
          {DAILY_GOAL_OPTIONS.map((goal) => {
            const selected = goal === dailyGoal.goal
            return (
              <button
                key={goal}
                type="submit"
                name="goal"
                value={goal}
                aria-pressed={selected}
                aria-label={format(h.goal.option, { label: h.goal.options[goal], xp: formatNumber(locale, goal) })}
                className={cn(
                  'rounded-[8px] border px-2 py-2 text-left transition-colors',
                  selected ? 'border-accent bg-accent-soft' : 'border-border-default bg-surface-card hover:border-accent',
                )}
              >
                <span className="block text-caption font-semibold text-ink-900">{h.goal.options[goal]}</span>
                <span className="block text-caption text-ink-600 tabular-nums">{formatNumber(locale, goal)} XP</span>
              </button>
            )
          })}
        </form>
        <p className="mt-2 text-caption text-ink-500">{h.goal.hint}</p>
      </details>
    </section>
  )
}

// Milestones reached, as stamps in the margin, and the closest one still to come.
function AchievementsNote({ profile, locale, h }: { profile: UserProfile; locale: Locale; h: H }) {
  const next = profile.nextAchievement
  return (
    <section aria-labelledby="conquistas" className="mt-8">
      <MarginLabel as="h2" id="conquistas">{h.achievements.title}</MarginLabel>
      {profile.achievements.length === 0 ? (
        <p className="nb-ink text-[18px] leading-9 mt-1">{h.achievements.empty}</p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-3">
          {profile.achievements.map(({ key }) => (
            <li key={key} title={h.achievements.items[key].detail}>
              <span className="nb-stamp">{h.achievements.items[key].name}</span>
            </li>
          ))}
        </ul>
      )}
      {next && (
        <div className="mt-4">
          <p className="text-caption text-ink-700">{format(h.achievements.next, { name: h.achievements.items[next.key].name })}</p>
          <div className="mt-1 flex items-center gap-2">
            <PencilProgress value={percent(next.current, next.target)} label={h.achievements.items[next.key].detail} className="flex-1 max-w-[200px]" />
            <span className="text-caption font-semibold text-ink-600 tabular-nums">
              {format(h.achievements.nextProgress, { current: formatNumber(locale, next.current), target: formatNumber(locale, next.target) })}
            </span>
          </div>
        </div>
      )}
    </section>
  )
}

function StreakNote({ profile, now, locale, t, h }: { profile: UserProfile; now: Date; locale: Locale; t: T; h: H }) {
  const status = streakStatus(profile.streak, profile.lastStudyDate, now)
  const count = profile.streak
  const text =
    status === 'none' ? t.margin.none
    : status === 'broken' ? t.margin.broken
    : status === 'active' ? plural(locale, count, t.margin.active)
    : plural(locale, count, t.margin.atRisk)

  return (
    <div className="mt-1">
      <p className="nb-ink text-[19px] leading-9">{t.margin.streak}</p>
      {count > 0 && (
        <Tally
          count={count}
          label={plural(locale, count, t.margin.tally)}
          more={(hidden) => `+${formatNumber(locale, hidden)}`}
          className="my-1"
        />
      )}
      <p className="nb-ink text-[18px] leading-9">{text}</p>
      {profile.today.streakFreezes > 0 && (
        <p className="mt-1 text-caption text-ink-600">{plural(locale, profile.today.streakFreezes, h.freezes.held)}</p>
      )}
    </div>
  )
}

function Notebooks({ notebooks, locale, t }: { notebooks: OpeningProgress[]; locale: Locale; t: T }) {
  return (
    <section aria-labelledby="meus-cadernos">
      <h2 id="meus-cadernos" className="font-display font-medium text-[28px] sm:text-[30px] leading-[72px] text-ink-900">
        {t.notebooks.title}
      </h2>
      {notebooks.length === 0 ? (
        <div className="max-w-xl">
          <p className="font-display font-medium text-[21px] text-ink-900">{t.notebooks.emptyTitle}</p>
          <p className="text-caption text-ink-600 mt-1">{t.notebooks.emptyText}</p>
        </div>
      ) : (
        <ul>
          {notebooks.map((opening) => (
            <NotebookRow key={opening.id} opening={opening} locale={locale} t={t} />
          ))}
        </ul>
      )}
      <Link href="/openings" className="inline-block mt-5 text-caption font-semibold text-accent hover:underline underline-offset-4">
        {t.notebooks.library} →
      </Link>
    </section>
  )
}

function NotebookRow({ opening, locale, t }: { opening: OpeningProgress; locale: Locale; t: T }) {
  const done = opening.totalLessons > 0 && opening.completedLessons >= opening.totalLessons
  const name = courseName(opening.name)
  const note = opening.isTutorial ? t.notebooks.tutorial : done ? t.notebooks.finished : null

  return (
    <li lang={opening.language}>
      <Link
        href={`/openings/${opening.slug}`}
        // The name over its pencil bar, the count on the right: the name keeps the whole width.
        className="group grid grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-3 sm:min-h-[72px]"
      >
        <ClothTab cloth={clothFor(opening.slug, opening.isTutorial)} className="row-span-2" />
        <span className="min-w-0">
          <span className="font-display font-medium text-[20px] sm:text-[23px] leading-tight text-ink-900 group-hover:text-accent transition-colors">
            {name}
          </span>
          {note && <span className="nb-ink text-caption text-ink-600 ml-2">{note}</span>}
        </span>
        <PencilProgress
          value={percent(opening.completedLessons, opening.totalLessons)}
          label={format(t.notebooks.progressIn, { name })}
          className="col-start-2 col-span-2 max-w-[420px]"
        />
        <span className="col-start-3 row-start-1 text-right text-caption font-semibold text-ink-600 whitespace-nowrap">
          {format(t.notebooks.progress, {
            done: formatNumber(locale, opening.completedLessons),
            total: formatNumber(locale, opening.totalLessons),
          })}
        </span>
      </Link>
    </li>
  )
}
