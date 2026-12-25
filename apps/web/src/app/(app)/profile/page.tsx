import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { isGuestEmail, type StudentRecord } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { formatMemberSince } from '@/lib/profile'
import { byProgress } from '@/lib/profile-notebook'
import { cleanCardName } from '@/lib/style-card'
import { TRAIL_FOLLOW_PATH, dashboardTrailEntry, deskOptions, trailAnswers, trailOptions } from '@/lib/trail'
import { NotebookSheet, RULED_SHEET } from '@/components/notebook'
import { cn } from '@/lib/cn'
import { getI18n } from '@/i18n/server'
import { format } from '@/i18n/format'
import { FirstPage, type FirstAction } from './FirstPage'
import { Notebooks } from './Notebooks'
import { Marks, Strength, Week } from './Record'
import { Everything } from './Everything'

const EMPTY_RECORD: StudentRecord = { strength: { rating: null, ratedAttempts: 0, monthAgo: null }, marks: { queen: null, mistake: null, mate: null } }

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.profile.meta.title }
}

// The student's notebook as they would show it to a friend: the first page tells what they know
// by heart and which pawn is the next queen; under it, the strength, the week and the marks. Four
// blocks and no more: the rest is folded at the foot, and the settings have a page of their own.
export default async function ProfilePage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/profile'))
  const { t: messages, locale } = await getI18n()
  const t = messages.profile
  const cookieStore = await cookies()

  const [profile, notebooks, record, trail] = await Promise.all([
    apiClient.progress.profile(session.apiToken, deskOptions(cookieStore, session.userId, locale)),
    apiClient.progress.notebooks(session.apiToken).then(byProgress),
    apiClient.progress.record(session.apiToken).catch(() => EMPTY_RECORD),
    apiClient.trail.progress(session.apiToken, trailOptions(cookieStore, session.userId)).catch(() => null),
  ])
  // A Server Component renders once per request: reading the clock here is deterministic.
  const now = new Date()
  // Only the first name, and never an e-mail: this is the page that gets shown.
  const name = isGuestEmail(profile.email) ? '' : cleanCardName(profile.name?.trim().split(/\s+/)[0])

  // Before the first opening the way on is the same as on Hoje: the trail for who is on it, else
  // the next lesson, with a way out for who does not know the moves.
  const entry = dashboardTrailEntry({ ...trailAnswers(cookieStore, session.userId), firstVisit: true, trail })
  const lesson = profile.continueLesson
  const action: FirstAction =
    entry === 'card' || !lesson
      ? { href: TRAIL_FOLLOW_PATH, label: messages.trail.continue, beginner: false }
      : { href: `/lessons/${lesson.lessonId}`, label: profile.lessonsCompleted === 0 ? t.empty.first : t.empty.next, beginner: entry === 'question' }

  return (
    <main className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <NotebookSheet className={cn('mx-auto max-w-[1180px]', RULED_SHEET)}>
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 leading-9">
          <span className="nb-ink text-[18px] sm:text-[20px]">{format(t.since, { since: formatMemberSince(profile.memberSince, locale) })}</span>
          <Link href="/ajustes" className="link-pen text-body">{messages.settings.title}</Link>
        </p>
        <FirstPage name={name} notebooks={notebooks} action={action} now={now} locale={locale} t={messages} />
        <Notebooks notebooks={notebooks.slice(1)} locale={locale} t={messages} />
        <div className="mt-9 grid gap-x-12 gap-y-9 md:grid-cols-2">
          <Strength strength={record.strength} locale={locale} t={t.strength} />
          <Week profile={profile} now={now} locale={locale} t={messages} />
        </div>
        <Marks marks={record.marks} locale={locale} t={t.marks} />
        <Everything profile={profile} name={name} locale={locale} t={messages} />
      </NotebookSheet>
    </main>
  )
}
