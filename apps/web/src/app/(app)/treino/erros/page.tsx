import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import type { GameMistakeOverview } from '@chess-openings/domain'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { MistakeImporter } from '@/components/mistakes/MistakeImporter'
import { buttonClasses } from '@/components/ui'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { getI18n } from '@/i18n/server'
import { TRAIL_PATH, isFromTrail } from '@/lib/trail'
import { plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.mistakes.meta.title }
}

// "Learn from your mistakes": the student's most common mistakes counted by kind and the button
// to train the ones due, then the search that turns their latest games into more cards.
export default async function MistakesPage({ searchParams }: { searchParams: Promise<{ de?: string }> }) {
  // `de=trilha`: opened as a step of the beginner trail, so the way back leads there.
  const fromTrail = isFromTrail(await searchParams)
  const session = await getSession()
  if (!session) redirect(loginPathFor('/treino/erros'))
  const [{ t, locale }, overview] = await Promise.all([getI18n(), apiClient.mistakes.overview(session.apiToken)])

  return (
    <div className="flex-1">
      <PageHeader>
        <Link href={fromTrail ? TRAIL_PATH : '/treino'} className="mb-1 inline-flex min-h-9 items-center gap-1 rounded-[6px] pr-2 text-[17px] font-semibold text-ink-600 hover:text-ink-900 transition-colors">
          <ChevronLeft className="w-4 h-4" aria-hidden />
          {fromTrail ? t.trail.backToTrail : t.puzzle.heading}
        </Link>
        <PageTitle>{t.mistakes.heading}</PageTitle>
      </PageHeader>
      <PageBody className="mx-auto w-full max-w-[1180px]">
        <p className="max-w-[62ch] text-[18px] leading-relaxed text-ink-700">{t.mistakes.intro}</p>
        <Summary overview={overview} locale={locale} t={t} />
        <MistakeImporter />
        {fromTrail && (
          <div className="mt-10 max-w-[640px] text-[18px] leading-relaxed text-ink-700">
            <h2 className="font-display font-medium text-[28px] leading-tight text-ink-900">{t.mistakes.noAccount.title}</h2>
            <p className="mt-2">{t.mistakes.noAccount.text}</p>
            <Link href={`/play?from=${encodeURIComponent(TRAIL_PATH)}`} className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'mt-4' })}>
              {t.mistakes.noAccount.play}
            </Link>
          </div>
        )}
      </PageBody>
    </div>
  )
}

function Summary({ overview, locale, t }: { overview: GameMistakeOverview; locale: Locale; t: Messages }) {
  const s = t.mistakes.summary
  const kinds = t.chess.sparring.review.kinds
  const most = overview.byKind[0]?.count ?? 0
  // Nothing found yet: the importer below is the whole page, without an empty block above it.
  if (overview.total === 0) return null
  return (
    <section aria-labelledby="erros-comuns" className="mt-10">
      <h2 id="erros-comuns" className="font-display font-medium text-[28px] text-ink-900">{s.title}</h2>
        <div className="mt-4 grid grid-cols-1 gap-8 @3xl:grid-cols-[minmax(0,1fr)_300px]">
          <ul className="flex flex-col gap-3">
            {overview.byKind.map(({ kind, count }) => (
              <li key={kind} className="rounded-[6px] border border-border-subtle bg-surface-card px-4 py-3">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-[18px] font-semibold text-ink-900">{kinds[kind]}</span>
                  <span className="text-[18px] text-ink-700 tabular-nums">{count}</span>
                </div>
                {/* Each bar against the most common kind, so the eye finds the pattern at once. */}
                <div aria-hidden className="mt-2 h-1.5 rounded-full bg-ink-100">
                  <div className="h-full rounded-full bg-ink-500" style={{ width: `${(100 * count) / Math.max(1, most)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <div>
            <p className="text-[17px] text-ink-600">{plural(locale, overview.total, s.total)}</p>
            {overview.due > 0 ? (
              <>
                <p className="mt-1 font-display font-semibold text-[32px] leading-tight text-ink-900">{plural(locale, overview.due, s.due)}</p>
                  <Link href="/treino/erros/jogar" className={buttonClasses({ size: 'lg', className: 'mt-4 w-full' })}>
                  {s.train}
                </Link>
              </>
            ) : (
              <p className="mt-1 text-[17px] leading-relaxed text-ink-600">{s.noneDue}</p>
            )}
          </div>
        </div>
    </section>
  )
}
