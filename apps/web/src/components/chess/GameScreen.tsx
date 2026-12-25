'use client'

import type { CSSProperties, ReactNode } from 'react'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { BoardResizeHandle } from './BoardResizeHandle'
import { formatEvaluation, whiteShare, type Evaluation } from '@/lib/eval-bar'
import type { CapturedRole, MaterialSide } from '@/lib/game-panel'
import { initialOf } from '@/lib/initial'
import type { SparringColor } from '@/lib/sparring'

// The game screen of /play, laid out like Lichess and Chess.com: the board is the protagonist
// (as tall as the window allows on a computer, the full width on a phone), a bar for each player
// right above and below it, and the move panel beside it (below it on a phone).
//
// `--board` is the board's side. On a computer it is the window's height minus the two bars and
// the margins (6rem), unless the width runs out first (the panel keeps at least 18rem); below
// `lg` it is the full width, short enough to leave the bars and some panel in view on a tablet.
// The handle at the board's corner makes it smaller (`--board-pref`, the size the student chose).
// `guest`: the guest notice above the page takes about 2.5rem of the height.
export function PlayScreen({
  guest,
  spoken,
  board,
  panel,
}: {
  guest: boolean
  // What a screen reader is told as the game goes. The region outlives both panels.
  spoken: string
  board: ReactNode
  panel: ReactNode
}) {
  return (
    <div
      style={{ '--play-offset': guest ? '2.5rem' : '0rem' } as CSSProperties}
      className="@container/play flex-1 min-w-0"
    >
      <div
        className={cn(
          '[--board:min(100cqw,max(16rem,calc(100dvh-22rem)))]',
          'lg:[--board:max(16rem,min(max(280px,var(--board-pref,100000px)),calc(100dvh-var(--play-offset)-6rem),calc(100cqw-22.5rem)))]',
          'flex flex-col items-center gap-3 pt-2 pb-4',
          'lg:flex-row lg:items-start lg:justify-center lg:gap-4 lg:px-5 lg:py-1 lg:pb-1',
        )}
      >
        <div className="flex w-full max-w-(--board) lg:w-auto lg:max-w-none">{board}</div>
        <div className="w-full px-3 sm:px-4 lg:px-0 lg:w-auto lg:flex-1 lg:min-w-[18rem] lg:max-w-[26rem] lg:h-[calc(var(--board)+5.5rem)]">
          {panel}
        </div>
        <p className="sr-only" aria-live="polite">
          {spoken}
        </p>
      </div>
    </div>
  )
}

// The board column: the opponent's bar, the board (with the thin evaluation bar glued to its
// side on a computer, a thin strip above it on a phone) and the student's bar.
export function BoardColumn({
  top,
  bottom,
  over = false,
  evalBar,
  children,
}: {
  top: ReactNode
  bottom: ReactNode
  // On a phone the last page of the game takes the place of the student's bar.
  over?: boolean
  evalBar?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1 w-full lg:w-auto">
      <div className="px-3 sm:px-0 lg:pl-4">{top}</div>
      {evalBar && <div className="lg:hidden px-3 sm:px-0">{evalBar}</div>}
      <div className="flex gap-1.5">
        {evalBar && <div className="hidden lg:flex">{evalBar}</div>}
        <div className="relative w-full lg:w-(--board) aspect-square">
          {children}
          <BoardResizeHandle className="hidden lg:flex" />
        </div>
      </div>
      <div className={cn('px-3 sm:px-0 lg:pl-4', over && 'max-sm:hidden')}>{bottom}</div>
    </div>
  )
}

// The walnut frame of the lessons' board, without the lesson's feedback rings.
export function GameBoardFrame({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 rounded-[10px] bg-(--board-frame) p-1 shadow-(--shadow-board) sm:rounded-[10px] max-sm:rounded-none max-sm:p-0">
      <div className="relative h-full w-full overflow-hidden rounded-[7px] max-sm:rounded-none">{children}</div>
    </div>
  )
}

// A black piece on the night page has nothing to stand out from: a thin light line goes around it.
const NIGHT_OUTLINE =
  'dark:[filter:drop-shadow(.5px_0_0_var(--color-piece-white))_drop-shadow(-.5px_0_0_var(--color-piece-white))_drop-shadow(0_.5px_0_var(--color-piece-white))_drop-shadow(0_-.5px_0_var(--color-piece-white))]'

const PIECE_NAME: Record<CapturedRole, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' }

// A player above or below the board: a monogram, the name, the rating (bots), the pieces this
// player took and the material lead, and who is to move. 2.5rem tall, like Lichess's user line.
export function PlayerBar({
  name,
  rating,
  bot,
  color,
  material,
  status,
}: {
  name: string
  rating?: number
  bot: boolean
  // The side this player has: the pieces it took are the other color.
  color: SparringColor
  material: MaterialSide
  status: string | null
}) {
  const { t } = useI18n()
  const g = t.chess.sparring.game
  const taken = color === 'white' ? 'b' : 'w'
  // Same pieces overlap a little, as on Chess.com, so a long row still fits.
  const groups = (['p', 'n', 'b', 'r', 'q'] as const)
    .map((role) => ({ role, count: material.captured.filter((r) => r === role).length }))
    .filter((group) => group.count > 0)

  return (
    <div className="flex h-10 items-center gap-2.5 min-w-0">
      <span
        aria-hidden
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] font-display text-[18px] font-semibold leading-none',
          bot ? 'bg-(--board-frame) text-brass-light' : 'bg-surface-sunken text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-strong)]',
        )}
      >
        {initialOf(name)}
      </span>
      <p className="flex items-baseline gap-1.5 min-w-0 shrink">
        <span className="truncate text-[17px] font-semibold text-ink-900">{name}</span>
        {rating !== undefined && <span className="shrink-0 text-[16px] text-ink-500 tabular-nums">({rating})</span>}
      </p>
      <span className="flex items-center min-w-0 overflow-hidden" aria-hidden>
        {groups.map((group) => (
          <span key={group.role} className="flex shrink-0 mr-1">
            {Array.from({ length: group.count }, (_, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- tiny static SVGs, no optimization to gain
              <img key={i} src={`/pieces/cburnett/${taken}${PIECE_NAME[group.role]}.svg`} alt="" className={cn('h-5 w-5', i > 0 && '-ml-2.5', taken === 'b' && NIGHT_OUTLINE)} />
            ))}
          </span>
        ))}
      </span>
      {material.advantage > 0 && (
        <span className="shrink-0 text-[16px] font-semibold text-ink-600 tabular-nums">
          <span aria-hidden>+{material.advantage}</span>
          <span className="sr-only">{format(g.ahead, { points: material.advantage })}</span>
        </span>
      )}
      {status && <span className={cn('ml-auto shrink-0 text-[16px] italic text-ink-600', bot && 'motion-safe:animate-pulse')}>{status}</span>}
    </div>
  )
}

// The engine's evaluation as a thin bar: 10px beside the board on a computer, a 6px strip on a
// phone. The number is in the bar's title and label; on a phone it is also written beside it.
export function GameEvalBar({ evaluation, orientation }: { evaluation: Evaluation | null; orientation: SparringColor }) {
  const { t } = useI18n()
  const share = evaluation ? whiteShare(evaluation) : 50
  const label = evaluation ? formatEvaluation(evaluation) : '…'
  const description = evaluation ? format(t.chess.evalBar.value, { value: label }) : t.chess.evalBar.computing
  const whiteFromStart = orientation === 'white'

  return (
    <div role="img" aria-label={description} title={description} className="flex w-full items-center gap-2 lg:h-full lg:w-2.5">
      <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-piece-black ring-1 ring-border-default lg:h-full lg:w-full lg:rounded-[4px]">
        <div
          className={cn(
            'absolute bg-piece-white motion-safe:transition-[width,height] duration-700 ease-out',
            // A horizontal strip on a phone, a vertical bar beside the board from lg up.
            'inset-y-0 w-(--share) lg:inset-y-auto lg:inset-x-0 lg:w-full lg:h-(--share)',
            whiteFromStart ? 'left-0 lg:bottom-0' : 'right-0 lg:top-0',
          )}
          style={{ '--share': `${share}%` } as CSSProperties}
        />
      </div>
      <span aria-hidden className="w-12 text-right text-[16px] font-semibold tabular-nums text-ink-700 lg:hidden">
        {label}
      </span>
    </div>
  )
}
