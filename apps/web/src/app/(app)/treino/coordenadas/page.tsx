import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { ChevronLeft } from 'lucide-react'
import { PageBody } from '@/components/layout/Page'
import { ReadTheBoard } from '@/components/coordinates/ReadTheBoard'
import { CoordinateDrill } from '@/components/coordinates/CoordinateDrill'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { COORDINATES_PATH, TRAIL_PATH, isFromTrail, trailOptions } from '@/lib/trail'
import { getI18n } from '@/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.coordinates.meta.title }
}

// Reading the squares. From the trail (`de=trilha`) or asking for the explanation: four short
// screens and five squares, never failed. Otherwise the full drill, optional, in the training.
export default async function CoordinatesPage({ searchParams }: { searchParams: Promise<{ de?: string; explicacao?: string }> }) {
  const search = await searchParams
  const fromTrail = isFromTrail(search)
  const session = await getSession()
  if (!session) redirect(loginPathFor(COORDINATES_PATH))
  const guided = fromTrail || search.explicacao === '1'
  const [{ t }, trail, overview] = await Promise.all([
    getI18n(),
    // The trail as the step starts, so its end screen can name the next one.
    fromTrail ? apiClient.trail.progress(session.apiToken, trailOptions(await cookies(), session.userId)).catch(() => null) : null,
    guided ? null : apiClient.coordinates.overview(session.apiToken).catch(() => null),
  ])

  return (
    <div className="flex-1">
      <PageBody compact className="w-full">
        <Link href={fromTrail ? TRAIL_PATH : '/treino'} className="mb-1 sm:mb-4 lg:mb-2 inline-flex min-h-9 items-center gap-1 rounded-[6px] pr-2 text-[17px] font-semibold text-ink-600 hover:text-ink-900 transition-colors">
          <ChevronLeft className="w-4 h-4" aria-hidden />
          {fromTrail ? t.trail.backToTrail : t.puzzle.heading}
        </Link>
        <h1 className="sr-only">{t.coordinates.heading}</h1>
        {guided ? <ReadTheBoard trail={fromTrail ? (trail ?? null) : null} /> : <CoordinateDrill overview={overview} />}
      </PageBody>
    </div>
  )
}
