import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { redirect } from 'next/navigation'
import { PUZZLE_RATING_SHOWN_FROM, PUZZLE_THEMES, puzzleRatingShown, type GameMistakeOverview, type PuzzleDaily, type PuzzleOverview, type SafetyOverview } from '@chess-openings/domain'
import { PageBody, PageHeader, PageTitle } from '@/components/layout/Page'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { MarginLabel } from '@/components/notebook'
import { buttonClasses } from '@/components/ui'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { cn } from '@/lib/cn'
import { getI18n } from '@/i18n/server'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.puzzle.meta.title }
}

// The training page: one main action (start the adaptive training), the puzzle of the day beside
// it, then the quick mode, the weak themes, the theme list and the student's openings. Two small
// API calls; the puzzles themselves load only on the board's page.
export default async function TrainingPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/treino'))
  const { t: messages, locale } = await getI18n()
  const t = messages.puzzle

  const [overview, daily, mistakes, safety] = await Promise.all([
    apiClient.puzzles.overview(session.apiToken),
    apiClient.puzzles.daily(session.apiToken).catch((): PuzzleDaily | null => null),
    apiClient.mistakes.overview(session.apiToken).catch((): GameMistakeOverview | null => null),
    apiClient.safety.overview(session.apiToken).catch((): SafetyOverview | null => null),
  ])

  return (
    <div className="flex-1">
      <PageHeader>
        <PageTitle>{t.heading}</PageTitle>
      </PageHeader>
      <PageBody className="mx-auto w-full max-w-[1180px]">
        {/* The margin (puzzle of the day, mistakes, safety, quick mode) is much taller than the opening
            section, so it spans both rows: the sections after the opening go in the second row of
            the main column, beside the margin. Below the grid they left a blank column on the left
            the margin's height. On a phone the order stays: opening, margin, the rest. */}
        <div className="grid grid-cols-1 gap-x-12 gap-y-10 @4xl:grid-cols-[minmax(0,1fr)_320px] @4xl:grid-rows-[auto_1fr]">
          <section aria-labelledby="treino" className="min-w-0 @4xl:col-start-1 @4xl:row-start-1">
            {puzzleRatingShown(overview.player.ratedAttempts) ? (
              <>
                <p className="text-[17px] font-semibold text-ink-600">{t.rating.label}</p>
                <p className="font-display font-semibold text-[48px] leading-none text-ink-900 tabular-nums">{formatNumber(locale, overview.player.rating)}</p>
                <p className="mt-2 text-[17px] text-ink-600">{plural(locale, overview.solved, t.rating.solved)}</p>
              </>
            ) : (
              <p className="text-[17px] text-ink-700">{format(t.rating.until, { count: overview.player.ratedAttempts, total: PUZZLE_RATING_SHOWN_FROM })}</p>
            )}

            <h2 id="treino" className="mt-8 font-display font-medium text-[32px] sm:text-[40px] leading-tight text-ink-900">
              {t.adaptive.title}
            </h2>
            <p className="mt-2 max-w-[60ch] text-[18px] leading-relaxed text-ink-700">{t.adaptive.detail}</p>
            <Link href="/treino/jogar" className={buttonClasses({ size: 'lg', className: 'mt-5 w-full sm:w-auto' })}>
              {t.adaptive.action}
            </Link>
          </section>

          <aside className="min-w-0 flex flex-col gap-8 @4xl:col-start-2 @4xl:row-start-1 @4xl:row-span-2 @4xl:border-l @4xl:border-dashed @4xl:border-ink-300 @4xl:pl-8">
            {daily && <DailyCard daily={daily} locale={locale} t={messages} />}
            <MistakesCard overview={mistakes} locale={locale} t={messages} />
            <SafetyEntry overview={safety} locale={locale} t={messages} />
            <section aria-labelledby="coordenadas">
              <MarginLabel id="coordenadas">{messages.coordinates.entry.title}</MarginLabel>
              <p className="mt-2 text-[17px] leading-relaxed text-ink-700">{messages.coordinates.entry.detail}</p>
              <Link href="/treino/coordenadas" className={buttonClasses({ variant: 'secondary', size: 'md', className: 'mt-3 w-full' })}>
                {messages.coordinates.entry.action}
              </Link>
            </section>
            <section aria-labelledby="rapido">
              <MarginLabel id="rapido">{t.rush.title}</MarginLabel>
              <p className="mt-2 text-[17px] leading-relaxed text-ink-700">{t.rush.detail}</p>
              {overview.rushBest > 0 && <p className="mt-1 text-[17px] font-semibold text-brass-ink">{format(t.rush.best, { best: overview.rushBest })}</p>}
              <Link href="/treino/rapido" className={buttonClasses({ variant: 'secondary', size: 'md', className: 'mt-3 w-full' })}>
                {t.rush.action}
              </Link>
            </section>
          </aside>

          <div data-training-more className="@container min-w-0 flex flex-col gap-14 @4xl:col-start-1 @4xl:row-start-2">
            <WeakThemes overview={overview} t={messages} />
            <Themes t={messages} />
            <Openings overview={overview} t={messages} />
          </div>
        </div>

        <p className="mt-12 border-t border-border-subtle pt-3 text-caption text-ink-500">
          <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noreferrer" className="hover:text-ink-700 underline-offset-4 hover:underline">
            {t.credit}
          </a>
        </p>
      </PageBody>
    </div>
  )
}

function DailyCard({ daily, locale, t }: { daily: PuzzleDaily; locale: Locale; t: Messages }) {
  const d = t.puzzle.daily
  const done = daily.result !== null
  // The position the student sees: after the opponent's move.
  const shown = daily.puzzle.moves[0]?.fen ?? daily.puzzle.fen
  return (
    <section aria-labelledby="puzzle-do-dia">
      <MarginLabel id="puzzle-do-dia">{d.title}</MarginLabel>
      <Link href="/treino/jogar?modo=diario" className="group mt-3 block rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <MiniBoard fen={shown} orientation={daily.puzzle.playerColor} label={d.title} className="w-full max-w-[280px] transition-transform group-hover:-translate-y-0.5" />
      </Link>
      <p className="mt-2 text-[17px] text-ink-700">{format(d.detail, { rating: formatNumber(locale, daily.puzzle.rating) })}</p>
      {done && (
        <p className={cn('mt-1 text-[17px] font-semibold', daily.result === 'failed' ? 'text-ink-600' : 'text-accent')}>
          {daily.result === 'failed' ? d.failed : `✓ ${d.solved}`}
        </p>
      )}
      {/* Secondary even when pending: the page has one main button, the adaptive training. */}
      <Link href="/treino/jogar?modo=diario" className={buttonClasses({ variant: 'secondary', size: 'md', className: 'mt-3 w-full' })}>
        {done ? d.again : d.action}
      </Link>
    </section>
  )
}

// The way into "learn from your mistakes": the student's own games as exercises.
function MistakesCard({ overview, locale, t }: { overview: GameMistakeOverview | null; locale: Locale; t: Messages }) {
  const e = t.mistakes.entry
  const due = overview?.due ?? 0
  return (
    <section aria-labelledby="meus-erros">
      <MarginLabel id="meus-erros">{e.title}</MarginLabel>
      <p className="mt-2 text-[17px] leading-relaxed text-ink-700">{e.detail}</p>
      {due > 0 && <p className="mt-1 text-[17px] font-semibold text-ink-900">{plural(locale, due, e.due)}</p>}
      <Link href="/treino/erros" className={buttonClasses({ variant: 'secondary', size: 'md', className: 'mt-3 w-full' })}>
        {e.action}
      </Link>
    </section>
  )
}

// The safety drill: "tap the pieces in danger", the habit that decides games below 1000.
function SafetyEntry({ overview, locale, t }: { overview: SafetyOverview | null; locale: Locale; t: Messages }) {
  const e = t.safety.entry
  const due = overview?.due ?? 0
  return (
    <section aria-labelledby="seguranca">
      <MarginLabel id="seguranca">{e.title}</MarginLabel>
      <p className="mt-2 text-[17px] leading-relaxed text-ink-700">{e.detail}</p>
      {due > 0 && <p className="mt-1 text-[17px] font-semibold text-ink-900">{plural(locale, due, e.due)}</p>}
      <Link href="/treino/seguranca" className={buttonClasses({ variant: 'secondary', size: 'md', className: 'mt-3 w-full' })}>
        {e.action}
      </Link>
    </section>
  )
}

function WeakThemes({ overview, t }: { overview: PuzzleOverview; t: Messages }) {
  const d = t.puzzle.dashboard
  const { weak, strong } = overview.dashboard
  const rate = (r: { successRate: number; attempts: number }) => format(d.rate, { rate: Math.round(r.successRate * 100), count: r.attempts })
  // Until there is something to show, the section stays out: a placeholder only pushes the
  // rest of the page down.
  if (weak.length === 0 && strong.length === 0) return null
  return (
    <section aria-labelledby="temas-fracos">
      <h2 id="temas-fracos" className="font-display font-medium text-[28px] text-ink-900">{d.title}</h2>
        <div className="mt-4 grid grid-cols-1 gap-8 @3xl:grid-cols-2">
          <ul className="flex flex-col gap-3">
            {weak.slice(0, 5).map((w) => (
              <li key={w.theme}>
                <Link href={`/treino/jogar?modo=tema&tema=${w.theme}`} className="flex items-baseline justify-between gap-4 rounded-[6px] border border-border-subtle bg-surface-card px-4 py-3 hover:border-border-strong">
                  <span className="text-[18px] font-semibold text-ink-900">{themeLabel(t, w.theme)}</span>
                  <span className="text-[16px] text-margin-ink tabular-nums">{rate(w)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {strong.length > 0 && (
            <div>
              <p className="text-[17px] font-semibold text-ink-600">{d.strong}</p>
              <ul className="mt-2 flex flex-col gap-1">
                {strong.slice(0, 5).map((s) => (
                  <li key={s.theme} className="flex items-baseline justify-between gap-4 text-[17px]">
                    <span className="text-ink-900">{themeLabel(t, s.theme)}</span>
                    <span className="text-accent tabular-nums">{rate(s)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
    </section>
  )
}

function Themes({ t }: { t: Messages }) {
  const th = t.puzzle.themes
  const explain: Record<string, string> = th.explain
  // Picking one theme is the rare path (the adaptive training already mixes them): folded away.
  return (
    <details className="group/temas">
      <summary className="flex cursor-pointer list-none items-center gap-2">
        <h2 id="temas" className="font-display font-medium text-[28px] text-ink-900">{th.title}</h2>
        <ChevronDown aria-hidden className="h-6 w-6 text-ink-500 transition-transform group-open/temas:rotate-180" />
      </summary>
      <ul className="mt-5 grid grid-cols-1 gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3">
        {PUZZLE_THEMES.map((theme) => (
          <li key={theme}>
            <Link
              href={`/treino/jogar?modo=tema&tema=${theme}`}
              className="block h-full rounded-[6px] border border-border-subtle bg-surface-card px-4 py-3 transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="block text-[18px] font-semibold text-ink-900">{themeLabel(t, theme)}</span>
              <span className="mt-1 block text-[17px] leading-snug text-ink-600">{explain[theme]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  )
}

function Openings({ overview, t }: { overview: PuzzleOverview; t: Messages }) {
  const o = t.puzzle.openings
  return (
    <section aria-labelledby="aberturas">
      <h2 id="aberturas" className="font-display font-medium text-[28px] text-ink-900">{o.title}</h2>
      <p className="mt-1 text-[17px] text-ink-600">{overview.openings.length > 0 ? o.detail : o.empty}</p>
      {overview.openings.length > 0 && (
        <>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[17px] text-ink-700">
            {overview.openings.map((opening) => (
              <li key={opening.name}>{opening.name}</li>
            ))}
          </ul>
          <Link href="/treino/jogar?modo=aberturas" className={buttonClasses({ variant: 'secondary', size: 'md', className: 'mt-4' })}>
            {o.action}
          </Link>
        </>
      )}
    </section>
  )
}

function themeLabel(t: Messages, theme: string): string {
  const names: Record<string, string> = t.puzzle.themes.names
  return names[theme] ?? theme
}
