import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { DrillPage } from '@/components/drill/DrillPage'
import { OwnMoveTrainer } from '@/components/repertoire/OwnMoveTrainer'
import { getI18n } from '@/i18n/server'
import { apiClient, type DueReview } from '@/lib/api-client'
import { REVIEWED_TODAY_COOKIE, parseReviewedToday } from '@/lib/review-session'
import { loginPathFor } from '@/lib/safe-next-path'
import { getSession } from '@/lib/session'
import { OWN_MOVES_PATH, reviewHref, splitSession } from '@/lib/today-plan'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.repertoire.practice.title }
}

// The student's own moves due today, then on to the lessons of the same session.
export default async function OwnMovesPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor(OWN_MOVES_PATH))
  const [{ t }, next, due, cookieStore] = await Promise.all([
    getI18n(),
    apiClient.repertoire.next(session.apiToken),
    apiClient.progress.dueReviews(session.apiToken).catch((): DueReview[] => []),
    cookies(),
  ])
  const reviewed = parseReviewedToday(cookieStore.get(REVIEWED_TODAY_COOKIE)?.value, session.userId).length
  const { lessons } = splitSession({ lessons: due.length, ownMoves: next.card ? next.dueLeft + 1 : 0 }, reviewed)

  return (
    <DrillPage back={{ href: '/repertorio', label: t.repertoire.meta.title }} heading={t.repertoire.practice.title} sound>
      <OwnMoveTrainer initial={next.card} dueLeft={next.dueLeft} userId={session.userId} lessonsHref={lessons > 0 ? reviewHref(due[0]) : null} />
    </DrillPage>
  )
}
