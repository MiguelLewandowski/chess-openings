import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { PageBody } from '@/components/layout/Page'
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
    <div className="flex-1">
      <PageBody compact className="w-full">
        <Link href={fromTrail ? TRAIL_PATH : '/treino'} className="mb-1 sm:mb-4 lg:mb-2 inline-flex min-h-9 items-center gap-1 rounded-[6px] pr-2 text-[17px] font-semibold text-ink-600 hover:text-ink-900 transition-colors">
          <ChevronLeft className="w-4 h-4" aria-hidden />
          {fromTrail ? t.trail.backToTrail : t.puzzle.heading}
        </Link>
        <h1 className="sr-only">{t.safety.heading}</h1>
        <SafetyTrainer initial={next.card} dueLeft={next.dueLeft} trail={trail} />
      </PageBody>
    </div>
  )
}
