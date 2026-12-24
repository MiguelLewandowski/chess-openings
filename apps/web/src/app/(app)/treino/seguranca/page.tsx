import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { DrillPage } from '@/components/drill/DrillPage'
import { SafetyTrainer } from '@/components/safety/SafetyTrainer'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { getI18n } from '@/i18n/server'
import { cookies } from 'next/headers'
import { TRAIL_PATH, isFromTrail, trailOptions } from '@/lib/trail'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.safety.meta.title }
}

// The safety drill: one position at a time, "tap the pieces in danger". The first comes with the
// page; the next ones from the board itself.
export default async function SafetyPage({ searchParams }: { searchParams: Promise<{ de?: string }> }) {
  // `de=trilha`: opened as a step of the beginner trail, so the way back leads there.
  const fromTrail = isFromTrail(await searchParams)
  const session = await getSession()
  if (!session) redirect(loginPathFor('/treino/seguranca'))
  const [{ t }, next, trail] = await Promise.all([
    getI18n(),
    apiClient.safety.next(session.apiToken),
    // Opened from the trail: the trail as the drill starts, so the goal of the step can be noticed.
    fromTrail ? apiClient.trail.progress(session.apiToken, trailOptions(await cookies(), session.userId)).catch(() => null) : null,
  ])

  return (
    <DrillPage back={fromTrail ? { href: TRAIL_PATH, label: t.trail.backToTrail } : { href: '/treino', label: t.common.nav.training }} heading={t.safety.heading}>
      <SafetyTrainer initial={next.card} dueLeft={next.dueLeft} trail={trail} />
    </DrillPage>
  )
}
