import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { MistakeImporter } from '@/components/mistakes/MistakeImporter'
import { BoardSheet, BoardSheetDetail, BoardSheetTitle, SheetTitle } from '@/components/notebook'
import { buttonClasses } from '@/components/ui'
import { apiClient } from '@/lib/api-client'
import { sanToLanguage } from '@/lib/notation-words'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { getI18n } from '@/i18n/server'
import { TRAIL_PATH, isFromTrail } from '@/lib/trail'
import { format, plural } from '@/i18n/format'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.mistakes.meta.title }
}

// The student's own mistakes. Who already brought games sees today's mistake first, on the board, with
// one button; the search for more games is folded under it. Without one for today, the search is
// the page.
export default async function MistakesPage({ searchParams }: { searchParams: Promise<{ de?: string }> }) {
  // `de=trilha`: opened as a step of the beginner trail, so the way back leads there.
  const fromTrail = isFromTrail(await searchParams)
  const session = await getSession()
  if (!session) redirect(loginPathFor('/treino/erros'))
  const [{ t, locale }, overview, next] = await Promise.all([
    getI18n(),
    apiClient.mistakes.overview(session.apiToken),
    apiClient.mistakes.next(session.apiToken).catch(() => null),
  ])
  const m = t.mistakes
  const card = next?.card ?? null
  const kinds = t.chess.sparring.review.kinds

  return (
    <BoardSheet
      phoneRoom="[--room:clamp(160px,100dvh-560px,100%)]"
      head={
        <>
          <p className="w-fit text-body leading-9">
            <Link href={fromTrail ? TRAIL_PATH : '/treino'} className="link-pen">{fromTrail ? t.trail.backToTrail : t.common.nav.training}</Link>
          </p>
          {card ? (
            <>
              <BoardSheetTitle>{m.today.title}</BoardSheetTitle>
              <BoardSheetDetail>{format(m.trainer.intro, { played: sanToLanguage(card.playedSan, locale) })}</BoardSheetDetail>
            </>
          ) : (
            <>
              <SheetTitle className="nb-clear">{overview.total > 0 ? m.today.none : m.today.first}</SheetTitle>
              <BoardSheetDetail>{overview.total > 0 ? m.today.noneDetail : m.today.firstDetail}</BoardSheetDetail>
            </>
          )}
        </>
      }
      board={
        card && (
          <Link href="/treino/erros/jogar" aria-label={m.today.redo} className="block rounded-[8px]">
            <MiniBoard fen={card.fen} orientation={card.playerColor} label={m.trainer.playAs[card.playerColor]} className="w-full" />
          </Link>
        )
      }
      foot={
        overview.total > 0 && (
          <Folded title={m.summary.title}>
            <ul className="max-w-[420px] text-body leading-9 text-ink-900">
              {overview.byKind.map(({ kind, count }) => (
                <li key={kind} className="flex justify-between gap-4">
                  <span>{kinds[kind]}</span>
                  <span className="tabular-nums">{count}</span>
                </li>
              ))}
            </ul>
          </Folded>
        )
      }
    >
      {card && (
        <>
          <Link href="/treino/erros/jogar" className={buttonClasses({ size: 'lg', className: 'my-3 flex w-full sm:my-[30px] sm:w-fit sm:min-w-[260px]' })}>
            {m.today.redo}
          </Link>
          {overview.due > 1 && <p className="nb-ink text-[20px] leading-9">{plural(locale, overview.due - 1, m.today.more)}</p>}
        </>
      )}
      {card ? (
        <Folded title={m.import.title}>
          <MistakeImporter />
        </Folded>
      ) : (
        <MistakeImporter />
      )}
      {fromTrail && (
        <p className="mt-9 max-w-[56ch] text-body leading-9 text-ink-700">
          {m.noAccount.text}{' '}
          <Link href={`/play?from=${encodeURIComponent(TRAIL_PATH)}`} className="link-pen">{m.noAccount.play}</Link>
        </p>
      )}
    </BoardSheet>
  )
}

function Folded({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/dobra">
      <summary className="flex h-9 w-fit cursor-pointer list-none items-center gap-1.5 text-body font-semibold text-ink-700 hover:text-ink-900 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown aria-hidden className="h-5 w-5 transition-transform group-open/dobra:rotate-180" />
      </summary>
      {children}
    </details>
  )
}
