import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { redirect } from 'next/navigation'
import { PUZZLE_THEMES, isGuestEmail, puzzleRatingShown, type GameMistakeOverview, type PuzzleOverview, type SafetyOverview } from '@chess-openings/domain'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { NotebookSheet, RULED_SHEET, SheetTitle } from '@/components/notebook'
import { buttonClasses } from '@/components/ui'
import { apiClient } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { courseName } from '@/lib/course-name'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { DEFAULT_BOT_LEVEL, botLevel } from '@/lib/sparring-bot'
import { openingGameHref } from '@/lib/sparring'
import { themesByNeed, trainingPuzzle } from '@/lib/training-page'
import { getI18n } from '@/i18n/server'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.puzzle.meta.title }
}

// The training page: the puzzle waiting for the student, on the board, and one button to solve it.
// Under it, a game of the opening they study; every other drill is folded away.
export default async function TrainingPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/treino'))
  const { t, locale } = await getI18n()
  const p = t.puzzle.page
  const token = session.apiToken

  const [overview, puzzle, mistakes, safety, opening, level] = await Promise.all([
    apiClient.puzzles.overview(token),
    trainingPuzzle(
      () => apiClient.puzzles.daily(token),
      () => apiClient.puzzles.next('adaptive', undefined, token),
    ),
    apiClient.mistakes.overview(token).catch(() => null),
    apiClient.safety.overview(token).catch(() => null),
    openingToPlay(token),
    apiClient.sparring.opponent(token).then((o) => botLevel(o.level).key).catch(() => DEFAULT_BOT_LEVEL),
  ])
  const opponent = t.chess.sparring.opponents[level]

  return (
    <div className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <NotebookSheet className={cn('mx-auto max-w-[1180px] max-sm:pb-1 lg:min-h-[calc(100dvh-4rem)]', RULED_SHEET)}>
        <div className="grid grid-cols-1 gap-x-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-rows-[auto_1fr]">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            {puzzle && <p className="nb-ink text-[20px] leading-9">{puzzle.daily ? p.daily : p.chosen}</p>}
            {/* Beside the board the sentence breaks in two lines, and hides the rule between them. */}
            <SheetTitle className="nb-clear max-sm:text-[30px] lg:min-h-[109px] lg:max-w-[7em] lg:pt-0">
              {puzzle ? p.find[puzzle.card.playerColor] : p.none}
            </SheetTitle>
            <p className="max-w-[46ch] text-[18px] leading-9 text-ink-700 sm:text-[20px]">{p.why}</p>
          </div>
          {puzzle && (
            <Link
              href={puzzle.href}
              aria-label={p.solve}
              className={cn(
                'mt-3 block rounded-[8px] max-sm:mx-auto sm:[--room:clamp(280px,100dvh-300px,520px)] lg:[--room:min(100dvh-17rem,40cqw,620px)] lg:col-start-2 lg:row-start-1 lg:row-span-2',
                // With its margin, whole lines of the sheet: the words under it stay on the rules.
                'w-(--room) supports-[width:round(down,1px,1px)]:w-[calc(round(down,var(--room),36px)-12px)]',
                // What is left of a phone once the rest of the page has its place; a guest has a line more on top.
                isGuestEmail(session.email) ? '[--room:clamp(160px,100dvh-565px,100%)]' : '[--room:clamp(170px,100dvh-520px,100%)] [@media(max-height:780px)]:max-sm:[--room:clamp(160px,100dvh-540px,100%)]',
              )}
            >
              {/* The position the student answers: after the opponent's move. */}
              <MiniBoard fen={puzzle.card.moves[0]?.fen ?? puzzle.card.fen} orientation={puzzle.card.playerColor} label={p.find[puzzle.card.playerColor]} className="w-full" />
            </Link>
          )}
          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            {puzzle && (
              <Link href={puzzle.href} className={buttonClasses({ size: 'lg', className: 'my-3 flex w-full sm:my-[30px] sm:w-fit sm:min-w-[260px]' })}>
                {p.solve}
              </Link>
            )}
            <p className="w-fit text-body leading-9">
              <Link href={opening ? openingGameHref(opening.slug) : '/play'} className="link-pen">
                {format(opening ? p.playOpening : p.playGame, { opponent })}
              </Link>
              {opening && <span className="block text-ink-700" lang={opening.language}>{courseName(opening.name)}</span>}
            </p>
            {puzzleRatingShown(overview.player.ratedAttempts) && (
              <p className="mt-9 w-fit text-body leading-9 text-ink-600 max-sm:hidden">{format(p.rating, { rating: formatNumber(locale, overview.player.rating) })}</p>
            )}
          </div>
        </div>
        <OtherDrills overview={overview} mistakes={mistakes} safety={safety} dailyDone={puzzle?.daily === false} t={t} locale={locale} />
      </NotebookSheet>
    </div>
  )
}

// The notebook on the desk when it is an opening (a book of endings has no opening to play), or
// the next one that is. The API answers only for branches the student has studied.
async function openingToPlay(token: string) {
  const notebooks = await apiClient.progress.notebooks(token).catch(() => [])
  const starts = await Promise.all(notebooks.slice(0, 3).map((n) => apiClient.openings.gameStart(n.slug, undefined, token).catch(() => null)))
  return notebooks.find((_, i) => starts[i]) ?? null
}

function OtherDrills({ overview, mistakes, safety, dailyDone, t, locale }: {
  overview: PuzzleOverview
  mistakes: GameMistakeOverview | null
  safety: SafetyOverview | null
  dailyDone: boolean
  t: Messages
  locale: Locale
}) {
  const { page: p, themes } = t.puzzle
  const explain: Record<string, string> = themes.explain
  const names: Record<string, string> = themes.names
  const mistakesDue = mistakes?.due ?? 0
  const safetyDue = safety?.due ?? 0
  const { ordered, weak } = themesByNeed(PUZZLE_THEMES, overview.dashboard.weak.map((w) => w.theme))
  return (
    <details className="group/outros sm:mt-9">
      <summary className="-my-1 flex h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-body font-semibold text-ink-700 hover:text-ink-900 [&::-webkit-details-marker]:hidden">
        {p.others}
        <ChevronDown aria-hidden className="h-5 w-5 transition-transform group-open/outros:rotate-180" />
        {mistakesDue + safetyDue > 0 && <span className="nb-ink ml-1 text-[18px] font-normal">{plural(locale, mistakesDue + safetyDue, p.due)}</span>}
      </summary>
      <div className="nb-clear mt-3">
        <ul className="grid grid-cols-1 gap-x-12 sm:grid-cols-2">
          <Drill href="/treino/erros" name={t.mistakes.entry.title} detail={t.mistakes.entry.detail} note={mistakesDue > 0 ? plural(locale, mistakesDue, p.due) : null} />
          <Drill href="/treino/seguranca" name={p.safety} detail={p.safetyDetail} note={safetyDue > 0 ? plural(locale, safetyDue, p.due) : null} />
          <Drill href="/treino/rapido" name={p.rush} detail={p.rushDetail} note={overview.rushBest > 0 ? format(p.rushBest, { best: overview.rushBest }) : null} />
          <Drill href="/treino/coordenadas" name={t.coordinates.entry.title} detail={t.coordinates.entry.detail} />
          {overview.openings.length > 0 && <Drill href="/treino/jogar?modo=aberturas" name={p.openings} detail={p.openingsDetail} />}
          {dailyDone && <Drill href="/treino/jogar?modo=diario" name={p.daily} detail={p.dailyDetail} />}
        </ul>
        <h2 className="mt-8 font-display text-[24px] font-medium text-ink-900">{themes.title}</h2>
        {weak.length > 0 && <p className="mt-1 text-body text-ink-700">{format(p.weak, { themes: weak.map((theme) => names[theme] ?? theme).join(', ') })}</p>}
        <ul className="mt-2 grid grid-cols-2 gap-x-6 sm:grid-cols-2 sm:gap-x-12">
          {ordered.map((theme) => (
            <li key={theme}>
              <Link href={`/treino/jogar?modo=tema&tema=${theme}`} className="group/tema block py-2">
                <span className="link-pen">{names[theme] ?? theme}</span>
                <span className="block text-body leading-snug text-ink-600 max-sm:hidden">{explain[theme]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </details>
  )
}

function Drill({ href, name, detail, note }: { href: string; name: string; detail: string; note?: string | null }) {
  return (
    <li className="py-2.5">
      <Link href={href} className="link-pen text-[19px]">{name}</Link>
      {note && <span className="nb-ink ml-3 text-[18px]">{note}</span>}
      <p className="text-body leading-snug text-ink-700">{detail}</p>
    </li>
  )
}
