import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { SoundToggle } from '@/components/habit/SoundToggle'
import { PageBody } from '@/components/layout/Page'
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
    <div className="flex-1">
      <PageBody compact className="w-full">
        <div className="mb-1 sm:mb-4 lg:mb-2 flex items-center justify-between gap-3">
          <Link href="/treino" className="inline-flex min-h-9 items-center gap-1 rounded-[6px] pr-2 text-caption font-semibold text-ink-600 hover:text-ink-900 transition-colors">
            <ChevronLeft className="w-4 h-4" aria-hidden />
            {t.puzzle.heading}
          </Link>
          <SoundToggle className="-my-0.5" />
        </div>
        <h1 className="sr-only">{t.puzzle.meta.rush}</h1>
        <PuzzleRush />
      </PageBody>
    </div>
  )
}
