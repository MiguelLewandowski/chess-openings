import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { isPuzzleTheme, type PuzzleCard, type PuzzleSource } from '@chess-openings/domain'
import { SoundToggle } from '@/components/habit/SoundToggle'
import { PageBody } from '@/components/layout/Page'
import { PuzzleTrainer } from '@/components/puzzle/PuzzleTrainer'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { getI18n } from '@/i18n/server'
import { cookies } from 'next/headers'
import { TRAIL_PATH, isFromTrail, trailOptions } from '@/lib/trail'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.puzzle.meta.play }
}

// The address speaks Portuguese, like the rest of the app's routes.
const SOURCES: Record<string, PuzzleSource> = { adaptativo: 'adaptive', tema: 'theme', aberturas: 'openings', diario: 'daily' }

// The board of a training run. The first puzzle comes with the page; the next ones come from the
// board itself (a Server Action), one at a time.
export default async function PuzzlePlayPage({ searchParams }: { searchParams: Promise<{ modo?: string; tema?: string; de?: string }> }) {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/treino/jogar'))
  const [{ modo, tema, de }, { t }] = await Promise.all([searchParams, getI18n()])
  // `de=trilha`: opened as a step of the beginner trail, so the way back leads there.
  const fromTrail = isFromTrail({ de })
  const theme = tema && isPuzzleTheme(tema) ? tema : undefined
  let source = SOURCES[modo ?? ''] ?? 'adaptive'
  if (source === 'theme' && !theme) source = 'adaptive'

  let first: PuzzleCard | null
  let player
  if (source === 'daily') {
    const [daily, next] = await Promise.all([apiClient.puzzles.daily(session.apiToken), apiClient.puzzles.next('adaptive', undefined, session.apiToken)])
    first = daily?.puzzle ?? next.puzzle
    player = next.player
    if (!daily) source = 'adaptive'
  } else {
    const next = await apiClient.puzzles.next(source, theme, session.apiToken)
    first = next.puzzle
    player = next.player
  }

  // Opened from the trail: the trail as the run starts, so the goal of the step can be noticed.
  const trail = fromTrail ? await apiClient.trail.progress(session.apiToken, trailOptions(await cookies(), session.userId)).catch(() => null) : null

  return (
    <div className="flex-1">
      <PageBody compact className="w-full">
        <div className="mb-1 sm:mb-4 lg:mb-2 flex items-center justify-between gap-3">
          <Link href={fromTrail ? TRAIL_PATH : '/treino'} className="inline-flex min-h-9 items-center gap-1 rounded-[6px] pr-2 text-caption font-semibold text-ink-600 hover:text-ink-900 transition-colors">
            <ChevronLeft className="w-4 h-4" aria-hidden />
            {fromTrail ? t.trail.backToTrail : t.puzzle.heading}
          </Link>
          <SoundToggle className="-my-0.5" />
        </div>
        <h1 className="sr-only">{t.puzzle.meta.play}</h1>
        <PuzzleTrainer key={`${source}:${theme ?? ''}`} initial={first} player={player} source={source} theme={theme} trail={trail} />
      </PageBody>
    </div>
  )
}
