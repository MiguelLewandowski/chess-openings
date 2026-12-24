import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { DrillPage } from '@/components/drill/DrillPage'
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
    <DrillPage back={fromTrail ? { href: TRAIL_PATH, label: t.trail.backToTrail } : { href: '/treino', label: t.common.nav.training }} heading={t.coordinates.heading}>
      {guided ? <ReadTheBoard trail={fromTrail ? (trail ?? null) : null} /> : <CoordinateDrill overview={overview} />}
    </DrillPage>
  )
}
