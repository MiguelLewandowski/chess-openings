import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Flame } from 'lucide-react'
import { isGuestEmail, practiceXp, type ContinueLesson, type OpeningProgress, type UserProfile } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { isStyleArchetype } from '@/lib/archetypes'
import {
  formatMemberSince,
  formatNextReview,
  lessonShortTitle,
  levelTitle,
  percent,
  streakStatus,
  styleTagLabel,
  weekActivity,
  type StreakStatus,
} from '@/lib/profile'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { MoveText } from '@/components/chess/MoveText'
import { NotationToggle } from '@/components/chess/NotationToggle'
import { Card, buttonClasses } from '@/components/ui'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { cn } from '@/lib/cn'
import { lineToLanguage } from '@/lib/notation-words'
import { lessonTitleParts } from '@/lib/lesson-title'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { getI18n } from '@/i18n/server'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import { messagesFor, type Messages } from '@/i18n/messages'
import { courseName } from '@/lib/course-name'
import { splitByLanguage } from '@/lib/course-language'
import { CourseLanguageBadge } from '../openings/OpeningCard'
import { StyleCard } from '@/components/chess/StyleCard'
import { cleanCardName, styleCard } from '@/lib/style-card'

type T = Messages['profile']

const STREAK_HINT: Record<StreakStatus, { text: 'hintNone' | 'hintBroken' | 'hintAtRisk' | 'hintActive'; className: string }> = {
  none: { text: 'hintNone', className: 'text-ink-500' },
  broken: { text: 'hintBroken', className: 'text-danger' },
  'at-risk': { text: 'hintAtRisk', className: 'text-warning-strong' },
  active: { text: 'hintActive', className: 'text-success' },
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.profile.meta.title }
}

export default async function ProfilePage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/profile'))
  const { t: messages, locale } = await getI18n()
  const t = messages.profile

  const profile = await apiClient.progress.profile(session.apiToken)
  // A guest's name is stored in Portuguese by the API; the screen names the guest in its language.
  const isGuest = isGuestEmail(profile.email)
  const displayName = isGuest ? messages.common.guest.name : profile.name || profile.email
  const firstName = isGuest ? displayName : (profile.name?.split(' ')[0] ?? displayName)

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={agendaLine(profile, locale, t)}>{firstName}</PageTitle>
        <StreakPill streak={profile.streak} locale={locale} t={t} />
      </PageHeader>

      {/* On a phone the study panel comes right after "continue", before the openings list;
          from lg it moves to a side column spanning both rows. */}
      <PageBody className="grid grid-cols-1 gap-x-8 gap-y-10 lg:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr] lg:items-start">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {/* The card is about one lesson of one course: it speaks the course language. */}
          <ContinueCard
            lesson={profile.continueLesson}
            locale={profile.continueLesson?.openingLanguage ?? locale}
            t={messagesFor(profile.continueLesson?.openingLanguage ?? locale).profile}
            languageBadge={Boolean(profile.continueLesson) && profile.continueLesson?.openingLanguage !== locale}
          />
        </div>

        <aside className="lg:col-start-2 lg:row-start-1 lg:row-span-2 flex flex-col gap-6">
          <StyleSeal styleArchetype={profile.styleArchetype} name={isGuest ? '' : cleanCardName(firstName)} t={messages.quiz} locale={locale} />
          <StudyPanel profile={profile} locale={locale} t={t} languageLabel={messages.common.language.label} />
          <AccountLine profile={profile} displayName={displayName} locale={locale} t={t} />
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          <OpeningsSection openings={profile.openings} locale={locale} t={t} otherLanguages={messages.common.courseLanguage.otherLanguages} />
        </div>
      </PageBody>
    </div>
  )
}

function agendaLine(profile: UserProfile, locale: Locale, t: T): string {
  const { due } = profile.reviews
  if (due > 0) return plural(locale, due, t.agenda.due)
  if (!profile.lastStudyDate) return t.agenda.nothingYet
  return t.agenda.nothingToday
}

function StreakPill({ streak, locale, t }: { streak: number; locale: Locale; t: T }) {
  return (
    <div
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-reward-soft text-reward-strong font-bold text-[13px] shrink-0"
      title={t.streak.title}
    >
      <Flame className="w-4 h-4" aria-hidden />
      {plural(locale, streak, t.streak.days)}
    </div>
  )
}

function ContinueCard({ lesson, locale, t, languageBadge }: { lesson: ContinueLesson | null; locale: Locale; t: T; languageBadge: boolean }) {
  if (!lesson) {
    return (
      <div className="py-6">
        <p className="font-display font-semibold text-[24px] text-ink-900">{t.continue.emptyTitle}</p>
        <p className="text-[15px] text-ink-600 mt-1">{t.continue.emptyText}</p>
      </div>
    )
  }

  const title = lessonShortTitle(lesson.lessonTitle, lesson.openingName)
  const parts = lessonTitleParts(lesson.lessonTitle, lesson.openingName)
  const href = `/lessons/${lesson.lessonId}`
  const left = lesson.remainingLessons

  return (
    <Card elevation="raised" className="@container p-5 sm:p-7" lang={locale}>
      <div className="flex flex-col @lg:flex-row gap-5 @lg:gap-8 @lg:items-center">
        <MiniBoard
          fen={lesson.fen}
          label={format(t.continue.finalPosition, { title })}
          className="w-full max-w-60 mx-auto @lg:mx-0 @lg:w-48 @3xl:w-60 shrink-0"
        />

        <div className="min-w-0 flex-1">
          {languageBadge && <CourseLanguageBadge language={lesson.openingLanguage} className="mb-2" />}
          <h2 className="font-display font-semibold text-[30px] @3xl:text-[38px] leading-[1.05] text-ink-900">{parts.name}</h2>
          <p className="text-[15px] text-ink-600 mt-1.5">
            {courseName(lesson.openingName)}
            {parts.moves && (
              <>
                {', '}
                <span className="moves">
                  <MoveText text={parts.moves} language={lesson.openingLanguage} />
                </span>
              </>
            )}
          </p>
          <p className="text-[15px] text-ink-600 leading-relaxed mt-3 max-w-md">
            {left > 0
              ? plural(locale, left, t.continue.left, { opening: courseName(lesson.openingName), xp: formatNumber(locale, practiceXp(5)) })
              : format(t.continue.allDone, { opening: courseName(lesson.openingName) })}
          </p>

          <Link href={href} className={buttonClasses({ size: 'lg', className: 'mt-6 w-full @sm:w-auto' })}>
            {lesson.hasProgress ? t.continue.continueLesson : t.continue.startLesson}
          </Link>
        </div>
      </div>
    </Card>
  )
}

// The courses of the interface language first; the others below, each row in its course's
// language with its badge, so no row mixes two languages.
function OpeningsSection({ openings, locale, t, otherLanguages }: { openings: OpeningProgress[]; locale: Locale; t: T; otherLanguages: string }) {
  const { own, others } = splitByLanguage(openings, locale)
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h2 className="font-display font-semibold text-[26px] text-ink-900">{t.openings.title}</h2>
        <Link href="/openings" className="text-[14px] font-semibold text-accent hover:underline underline-offset-4 shrink-0">
          {t.openings.seeAll}
        </Link>
      </div>

      {openings.length === 0 ? (
        <p className="text-[15px] text-ink-600">{t.openings.empty}</p>
      ) : (
        <>
          {own.length > 0 && (
            <ul className="divide-y divide-border-subtle border-y border-border-subtle">
              {own.map((opening) => (
                <OpeningRow key={opening.id} opening={opening} locale={locale} t={t} />
              ))}
            </ul>
          )}
          {others.length > 0 && (
            <>
              <h3 className={cn('font-display font-semibold text-[20px] text-ink-900 mb-2', own.length > 0 && 'mt-8')}>{otherLanguages}</h3>
              <ul className="divide-y divide-border-subtle border-y border-border-subtle">
                {others.map((opening) => (
                  <OpeningRow key={opening.id} opening={opening} locale={opening.language} t={messagesFor(opening.language).profile} languageBadge />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  )
}

// One opening per row, like a contents page: name and first moves, then how far the student went.
function OpeningRow({ opening, locale, t, languageBadge = false }: { opening: OpeningProgress; locale: Locale; t: T; languageBadge?: boolean }) {
  const value = percent(opening.completedLessons, opening.totalLessons)
  const done = opening.totalLessons > 0 && opening.completedLessons === opening.totalLessons
  const tag = opening.styleTags[0]

  return (
    <li lang={opening.language}>
      <Link
        href={`/openings/${opening.slug}`}
        className="group grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_200px] gap-x-6 gap-y-2 py-4 sm:items-center"
      >
        <span className="min-w-0">
          <span className="block font-display font-semibold text-[20px] text-ink-900 truncate group-hover:text-accent transition-colors">
            {courseName(opening.name)}
          </span>
          {opening.firstMoves && (
            <span className="block moves italic text-[16px] text-ink-600 truncate">
              {/* The profile does not carry the course language yet: the line follows the interface. */}
              <MoveText text={lineToLanguage(opening.firstMoves, opening.language)} language={opening.language} />
            </span>
          )}
          {tag && <span className="block text-[13px] text-ink-500 mt-0.5">{styleTagLabel(tag, t.styleTags)}</span>}
          {languageBadge && <CourseLanguageBadge language={opening.language} className="mt-1.5" />}
        </span>
        <span className="block">
          <ProgressBar value={value} barClassName={done ? 'bg-reward' : 'bg-accent'} label={format(t.openings.progressIn, { name: courseName(opening.name) })} />
          <span className="block mt-1.5 text-[13px] text-ink-600">
            {done
              ? t.openings.allDone
              : plural(locale, opening.totalLessons, t.openings.doneOf, { done: formatNumber(locale, opening.completedLessons) })}
          </span>
        </span>
      </Link>
    </li>
  )
}

// Level, streak and reviews in one panel: three readings of the same study, not three products.
function StudyPanel({
  profile,
  locale,
  t,
  languageLabel,
}: {
  profile: UserProfile
  locale: Locale
  t: T
  languageLabel: string
}) {
  const { level, xpIntoLevel, xpForNextLevel } = profile.level
  const hint = STREAK_HINT[streakStatus(profile.streak, profile.lastStudyDate)]
  const week = weekActivity(profile.lastStudyDate, profile.lastRunLength, locale)
  const { reviews } = profile

  return (
    <Card className="p-5 sm:p-6 divide-y divide-border-subtle [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
      <section aria-label={t.level.section}>
        <p className="font-display font-semibold text-[22px] text-ink-900">
          {t.level.word} <span className="oldstyle-nums">{formatNumber(locale, level)}</span>, {levelTitle(level, t.levels).toLowerCase()}
        </p>
        <ProgressBar
          value={percent(xpIntoLevel, xpForNextLevel)}
          barClassName="bg-reward"
          label={t.level.progress}
          className="mt-3"
        />
        <p className="mt-2 text-[13px] text-ink-600">
          {format(t.level.xpToNext, {
            xp: formatNumber(locale, xpForNextLevel - xpIntoLevel),
            next: formatNumber(locale, level + 1),
            total: formatNumber(locale, profile.xp),
          })}
        </p>
      </section>

      <section aria-label={t.reviews.title}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-display font-semibold text-[22px] text-ink-900">{t.reviews.title}</p>
          {reviews.due > 0 ? (
            <Link href="/openings" className={buttonClasses({ size: 'sm' })}>
              {format(t.reviews.reviewNow, { count: formatNumber(locale, reviews.due) })}
            </Link>
          ) : (
            <span className="text-[13px] font-semibold text-success">{t.reviews.upToDate}</span>
          )}
        </div>
        <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-[14px]">
          <dt className="text-ink-600">{t.reviews.today}</dt>
          <dd className="text-ink-900 font-semibold text-right">{formatNumber(locale, reviews.due)}</dd>
          <dt className="text-ink-600">{t.reviews.next}</dt>
          <dd className="text-ink-900 font-semibold text-right">
            {reviews.nextReview ? formatNextReview(reviews.nextReview, locale) : t.reviews.noneScheduled}
          </dd>
          <dt className="text-ink-600" title={t.reviews.masteredHint}>
            {t.reviews.mastered}
          </dt>
          <dd className="text-ink-900 font-semibold text-right">
            {format(t.reviews.masteredOf, {
              mastered: formatNumber(locale, reviews.mastered),
              scheduled: formatNumber(locale, reviews.scheduled),
            })}
          </dd>
        </dl>
      </section>

      <section aria-label={t.streak.section}>
        <p className="font-display font-semibold text-[22px] text-ink-900">
          <span className="oldstyle-nums">{formatNumber(locale, profile.streak)}</span> {plural(locale, profile.streak, t.streak.inARow)}
        </p>
        <ol className="grid grid-cols-7 gap-1 mt-3" aria-label={t.streak.week}>
          {week.map((day) => (
            <li key={day.name} className="flex flex-col items-center gap-1">
              <span
                aria-label={`${day.name}: ${day.studied ? t.streak.studied : day.isFuture ? t.streak.future : t.streak.notStudied}`}
                className={cn(
                  'w-7 h-7 rounded-full',
                  day.studied && 'bg-reward',
                  !day.studied && day.isToday && 'border-2 border-reward',
                  !day.studied && !day.isToday && 'bg-surface-sunken',
                )}
              />
              <span className={cn('text-[12px]', day.isToday ? 'font-semibold text-ink-900' : 'text-ink-500')}>{day.label}</span>
            </li>
          ))}
        </ol>
        <p className={cn('text-[13px] leading-snug mt-3', hint.className)}>{t.streak[hint.text]}</p>
      </section>

      <section aria-label={t.preferences.notation}>
        <p className="text-[14px] text-ink-700">
          {t.preferences.notationLead} (<span className="moves">{t.preferences.notationSample}</span>) {t.preferences.notationOr} (
          {t.preferences.notationWords})
        </p>
        <NotationToggle className="mt-3" />
      </section>

      <section aria-label={languageLabel}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[14px] font-semibold text-ink-900">{languageLabel}</p>
          <LanguageSwitcher className="shrink-0 border border-border-default" />
        </div>
        <p className="mt-1.5 text-[13px] text-ink-500 leading-snug">{t.preferences.languageHint}</p>
      </section>
    </Card>
  )
}

// The style card as a seal: the archetype saved by the quiz, or the invitation to take it.
function StyleSeal({ styleArchetype, name, t, locale }: { styleArchetype: string | null; name: string; t: Messages['quiz']; locale: Locale }) {
  if (!isStyleArchetype(styleArchetype)) {
    return (
      <Card className="p-5">
        <h2 className="font-display font-semibold text-[22px] text-ink-900">{t.profile.title}</h2>
        <p className="mt-2 text-[14px] text-ink-600 leading-snug">{t.profile.invite}</p>
        <Link href="/quiz" className="mt-3 inline-block text-[14px] font-semibold text-accent hover:underline underline-offset-4">
          {t.profile.inviteLink}
        </Link>
      </Card>
    )
  }
  const card = styleCard(styleArchetype, t, locale)
  return (
    <Card className="p-5">
      <h2 className="font-display font-semibold text-[22px] text-ink-900">{t.profile.title}</h2>
      <div className="mt-4 flex gap-4 items-start">
        <StyleCard card={card} name={name} compact labels={{ label: t.card.label, playsLike: t.card.playsLike }} className="shrink-0" />
        <div className="min-w-0">
          <p className="font-display font-medium text-[24px] leading-tight text-ink-900">{card.title}</p>
          <p className="font-display italic text-[16px] text-ink-600">
            {t.card.playsLike} {card.champion.split(' ').slice(-1)[0]}
          </p>
          <p className="mt-2 text-[14px] font-semibold text-accent">{card.path}</p>
          <Link href="/quiz" className="mt-2 inline-block text-[14px] text-ink-600 underline underline-offset-4 hover:text-ink-900">
            {t.profile.retake}
          </Link>
        </div>
      </div>
    </Card>
  )
}

function AccountLine({ profile, displayName, locale, t }: { profile: UserProfile; displayName: string; locale: Locale; t: T }) {
  const archetype = isStyleArchetype(profile.styleArchetype) ? t.archetypes[profile.styleArchetype] : null

  return (
    <div className="px-1 text-[13px] text-ink-600 leading-relaxed">
      <p className="font-semibold text-ink-900 text-[14px]">{displayName}</p>
      {profile.name && !isGuestEmail(profile.email) && <p>{profile.email}</p>}
      <p>
        {format(t.account.summary, {
          done: formatNumber(locale, profile.lessonsCompleted),
          total: formatNumber(locale, profile.totalLessons),
          since: formatMemberSince(profile.memberSince, locale),
        })}
      </p>
      {archetype && <p>{format(t.account.style, { name: archetype })}</p>}
    </div>
  )
}
function ProgressBar({
  value,
  barClassName,
  label,
  className,
}: {
  value: number
  barClassName: string
  label: string
  className?: string
}) {
  return (
    <div
      className={cn('h-2 w-full rounded-full bg-surface-sunken overflow-hidden', className)}
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={cn('h-full rounded-full', barClassName)} style={{ width: `${value}%` }} />
    </div>
  )
}
