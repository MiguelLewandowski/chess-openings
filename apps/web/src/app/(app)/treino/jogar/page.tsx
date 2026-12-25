import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { isPuzzleTheme, type PuzzleCard, type PuzzleSource } from '@chess-openings/domain'
import { DrillPage } from '@/components/drill/DrillPage'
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
    <DrillPage back={fromTrail ? { href: TRAIL_PATH, label: t.trail.backToTrail } : { href: '/treino', label: t.common.nav.training }} heading={t.puzzle.meta.play} sound>
      <PuzzleTrainer key={`${source}:${theme ?? ''}`} initial={first} player={player} source={source} theme={theme} fromTrail={fromTrail} trail={trail} />
    </DrillPage>
  )
}
