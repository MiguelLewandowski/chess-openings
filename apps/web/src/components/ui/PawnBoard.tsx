import Link from 'next/link'
import type { Notebook } from '@chess-openings/domain'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { format } from '@/i18n/format'
import { pawnFileLabel } from '@/lib/pawn'
import { cn } from '@/lib/cn'
import { BOARD_RANKS, FRAME, PrintedBoard } from './PrintedBoard'

// A notebook as the board of its pawns: one file per lesson, its number under it, the squares a
// pawn can walk to today lit up. The data is a `Notebook` of the domain, as the API gives it
// (`notebook` of an opening, or /progress/notebooks).
//
//   <PawnBoard notebook={notebook} t={t.pawn} locale={locale} current={8} href={(p) => `/lessons/${p.lessonId}`} />
//   <PawnBoard notebook={notebook} t={t.pawn} locale={locale} square={25} numbers={false} />
//
// `square` is the size of a square at full width (37 on the dashboard, 30 on the course, 25 on
// the profile); in a narrower box the board shrinks to fit, 15 files down to 24 px each on a
// phone. With `href` each file is a link, reached by the keyboard and named for a screen reader;
// without it the board is one picture with one name. Server and client components can use it.
export function PawnBoard({
  notebook,
  t,
  locale,
  square = 37,
  numbers = true,
  current,
  href,
  onRules = false,
  className,
}: {
  notebook: Pick<Notebook, 'name' | 'side' | 'pawns' | 'count'>
  t: Messages['pawn']
  locale: Locale
  square?: number
  numbers?: boolean
  // The order of the lesson the student is on: its number prints in bold.
  current?: number
  href?: (pawn: Notebook['pawns'][number]) => string
  // On the ruled sheet, inside an `@container` as wide as its place: takes whole lines of the
  // ruling (36px), so what is written under it stands on the rules.
  onRules?: boolean
  className?: string
}) {
  const { pawns, side, count, name } = notebook
  const width = pawns.length * square + 2 * FRAME
  const files = pawns.map((pawn) => ({ key: pawn.lessonId, rank: pawn.rank, lit: pawn.litSquare }))
  const summary = format(t.boardLabel, { course: name, queens: count.queens, onTheWay: count.onTheWay, canWalk: count.canWalk })
  const frame = `${(100 * FRAME) / width}%`
  const fullWidth = `calc(${width}px * var(--board-scale, 1))`
  // On a phone the board of a short course would stand taller than it tells: its squares stop at
  // the size of the ones of a twelve-lesson course.
  const maxWidth = onRules ? `min(${fullWidth}, ${(pawns.length * 100) / 12}cqw)` : fullWidth
  const ratio = (BOARD_RANKS * square + 2 * FRAME) / width
  const minHeight = onRules ? `round(up, min(100cqw, ${maxWidth}) * ${ratio.toFixed(4)} + ${numbers ? NUMBERS_HEIGHT : 0}px, 36px)` : undefined

  return (
    <div className={cn('relative w-full', className)} style={{ maxWidth, minHeight }} {...(href ? {} : { role: 'img', 'aria-label': summary })}>
      <PrintedBoard files={files} side={side} square={square} className="block h-auto w-full" />
      {numbers && !href && (
        <div aria-hidden className="grid" style={{ gridTemplateColumns: `repeat(${pawns.length}, 1fr)`, paddingInline: frame }}>
          {pawns.map((pawn) => <FileNumber key={pawn.lessonId} order={pawn.order} current={pawn.order === current} />)}
        </div>
      )}
      {href && (
        <ol aria-label={summary} className="grid" style={{ gridTemplateColumns: `repeat(${pawns.length}, 1fr)`, paddingInline: frame }}>
          {pawns.map((pawn) => (
            <li key={pawn.lessonId} className="group min-w-0">
              <Link
                href={href(pawn)}
                prefetch={false}
                title={`${pawn.order}. ${pawn.title}`}
                aria-label={pawnFileLabel(t, locale, pawn)}
                aria-current={pawn.order === current ? 'step' : undefined}
                className="block rounded-[2px] outline-none"
              >
                {numbers && <FileNumber order={pawn.order} current={pawn.order === current} />}
                {/* The whole file answers the pointer and shows the focus, number included. */}
                <span
                  aria-hidden
                  style={{ width: `calc((100% - 2 * ${frame}) / ${pawns.length})` }}
                  className="absolute inset-y-0 transition-colors duration-150 group-hover:bg-[color-mix(in_srgb,var(--color-pen)_9%,transparent)] group-focus-within:shadow-focus"
                />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

// The line of the file numbers: `pt-1` and one line of `text-caption leading-tight`.
const NUMBERS_HEIGHT = 24

function FileNumber({ order, current }: { order: number; current: boolean }) {
  return (
    <span className={cn('block pt-1 text-center text-caption leading-tight tabular-nums max-[380px]:tracking-[-0.06em]', current ? 'font-bold text-ink-900' : 'text-ink-600')}>
      {order}
    </span>
  )
}
