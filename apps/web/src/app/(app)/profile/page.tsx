import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Flame } from 'lucide-react'
import { isGuestEmail, type UserProfile } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { isStyleArchetype } from '@/lib/archetypes'
import {
  formatMemberSince,
  formatNextReview,
  levelTitle,
  percent,
  streakStatus,
  weekActivity,
  type StreakStatus,
} from '@/lib/profile'
import { NotationToggle } from '@/components/chess/NotationToggle'
import { Card, buttonClasses } from '@/components/ui'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { cn } from '@/lib/cn'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { getI18n } from '@/i18n/server'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { StyleCard } from '@/components/chess/StyleCard'
import { cleanCardName, styleCard } from '@/lib/style-card'
import { StudyRemindersSwitch } from './StudyRemindersSwitch'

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
  // A guest has no real e-mail, so there is nothing to switch.
  const reminders = isGuest ? null : await apiClient.reminders.preference(session.apiToken)
  const displayName = isGuest ? messages.common.guest.name : profile.name || profile.email
  const firstName = isGuest ? displayName : (profile.name?.split(' ')[0] ?? displayName)

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle subtitle={agendaLine(profile, locale, t)}>{firstName}</PageTitle>
        <StreakPill streak={profile.streak} locale={locale} t={t} />
      </PageHeader>

      {/* Who you are and how you study; the plan for today lives on the dashboard (/painel). */}
      <PageBody className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="min-w-0 flex flex-col gap-6">
          <StudyPanel profile={profile} locale={locale} t={t} />
          <Preferences t={t} languageLabel={messages.common.language.label} reminders={reminders} remindersT={messages.reminders.profile} />
        </div>

        <aside className="flex flex-col gap-6">
          <StyleSeal styleArchetype={profile.styleArchetype} name={isGuest ? '' : cleanCardName(firstName)} t={messages.quiz} locale={locale} />
          <AccountLine profile={profile} displayName={displayName} locale={locale} t={t} />
        </aside>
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

// Level, streak and reviews in one panel: three readings of the same study, not three products.
function StudyPanel({ profile, locale, t }: { profile: UserProfile; locale: Locale; t: T }) {
  const { level, xpIntoLevel, xpForNextLevel } = profile.level
  const hint = STREAK_HINT[streakStatus(profile.streak, profile.lastStudyDate)]
  const week = weekActivity(profile.lastStudyDate, profile.lastRunLength, locale, new Date(), profile.frozenDays)
  const { reviews } = profile
  const frozenLabel = t.streak.frozen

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
            <Link href="/painel" className={buttonClasses({ size: 'sm' })}>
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
                aria-label={`${day.name}: ${day.studied ? t.streak.studied : day.frozen ? frozenLabel : day.isFuture ? t.streak.future : t.streak.notStudied}`}
                title={day.frozen ? frozenLabel : undefined}
                className={cn(
                  'w-7 h-7 rounded-full',
                  day.studied && 'bg-reward',
                  // Saved by a freeze: held, not studied. A dashed ring in the accent, not the reward.
                  day.frozen && 'border-2 border-dashed border-accent bg-accent-subtle',
                  !day.studied && !day.frozen && day.isToday && 'border-2 border-reward',
                  !day.studied && !day.frozen && !day.isToday && 'bg-surface-sunken',
                )}
              />
              <span className={cn('text-[12px]', day.isToday ? 'font-semibold text-ink-900' : 'text-ink-500')}>{day.label}</span>
            </li>
          ))}
        </ol>
        <p className={cn('text-[13px] leading-snug mt-3', hint.className)}>{t.streak[hint.text]}</p>
      </section>

    </Card>
  )
}

// Settings: how moves are written, the language of the screens and the review e-mail.
function Preferences({
  t,
  languageLabel,
  reminders,
  remindersT,
}: {
  t: T
  languageLabel: string
  reminders: { enabled: boolean } | null
  remindersT: Messages['reminders']['profile']
}) {
  return (
    <Card className="p-5 sm:p-6 divide-y divide-border-subtle [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
      <h2 className="font-display font-semibold text-[22px] text-ink-900">{t.preferences.title}</h2>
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

      {reminders && (
        <section aria-label={remindersT.label}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[14px] font-semibold text-ink-900">{remindersT.label}</p>
            <StudyRemindersSwitch initial={reminders.enabled} />
          </div>
          <p className="mt-1.5 text-[13px] text-ink-500 leading-snug">{remindersT.hint}</p>
        </section>
      )}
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
