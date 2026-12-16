import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { PageBody } from '@/components/layout/Page'
import { PuzzleRush } from '@/components/puzzle/PuzzleRush'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { getI18n } from '@/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.puzzle.meta.rush }
}

// The quick mode. The run's puzzles come with the page (one query on the API): the clock must
// never wait for the network.
export default async function PuzzleRushPage({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/treino/rapido'))
  const [{ r }, { t }, rush] = await Promise.all([searchParams, getI18n(), apiClient.puzzles.rush(session.apiToken)])

  return (
    <div className="flex-1">
      <PageBody compact className="mx-auto w-full max-w-[1360px]">
        <Link href="/treino" className="mb-1 sm:mb-4 inline-flex min-h-9 items-center gap-1 rounded-[6px] pr-2 text-[15px] font-semibold text-ink-600 hover:text-ink-900 transition-colors">
          <ChevronLeft className="w-4 h-4" aria-hidden />
          {t.puzzle.heading}
        </Link>
        <h1 className="sr-only">{t.puzzle.meta.rush}</h1>
        {/* A new run (?r=…) gets a fresh batch and starts the clock at once. */}
        <PuzzleRush key={r ?? 'first'} puzzles={rush.puzzles} best={rush.best} autoStart={Boolean(r)} />
      </PageBody>
    </div>
  )
}
