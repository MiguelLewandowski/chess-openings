import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { DrillPage } from '@/components/drill/DrillPage'
import { PuzzleRush } from '@/components/puzzle/PuzzleRush'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { getI18n } from '@/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.puzzle.meta.rush }
}

// The quick mode. The run (and its puzzles) is opened on "Start", not on the page load: the API
// times the run from when it served the puzzles.
export default async function PuzzleRushPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/treino/rapido'))
  const { t } = await getI18n()

  return (
    <DrillPage back={{ href: '/treino', label: t.common.nav.training }} heading={t.puzzle.meta.rush} sound>
      <PuzzleRush />
    </DrillPage>
  )
}
