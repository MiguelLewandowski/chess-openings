'use client'

import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'
import { moveGrid, type MoveCell } from '@/lib/game-panel'
import { useNotationStyle } from '@/lib/notation-preference'
import { sanToLanguage, sanToWords } from '@/lib/notation-words'

// The move list of the game panel, as on Lichess: two numbered columns on a computer, one
// scrolling line on a phone. Each move is a button that shows its position; the one shown is
// highlighted, and the review marks the costly ones in red ("?").
export function GameMoveList({
  sans,
  startFen,
  viewed,
  marked,
  result,
  onView,
}: {
  // The SAN of each move, in English (the list writes it in the interface language).
  sans: string[]
  startFen: string
  // The ply on the board (0 is the starting position).
  viewed: number
  // Plies the review found costly.
  marked: ReadonlySet<number>
  // "1-0", "0-1", "½-½" once the game is over.
  result: string | null
  onView: (ply: number) => void
}) {
  const { t, locale } = useI18n()
  const notation = useNotationStyle()
  const rows = moveGrid(
    sans.map((san) => sanToLanguage(san, locale)),
    startFen,
  )
  const columnRef = useRef<HTMLOListElement>(null)
  const lineRef = useRef<HTMLOListElement>(null)

  // Keeps the move shown in view inside the list, without ever scrolling the page itself.
  useEffect(() => {
    for (const list of [columnRef.current, lineRef.current]) {
      if (!list || list.offsetParent === null) continue
      const current = list.querySelector<HTMLElement>('[aria-current="true"]')
      if (!current) {
        list.scrollTop = 0
        list.scrollLeft = 0
        continue
      }
      const box = list.getBoundingClientRect()
      const cell = current.getBoundingClientRect()
      if (cell.top < box.top) list.scrollTop += cell.top - box.top
      else if (cell.bottom > box.bottom) list.scrollTop += cell.bottom - box.bottom
      if (cell.left < box.left) list.scrollLeft += cell.left - box.left - 8
      else if (cell.right > box.right) list.scrollLeft += cell.right - box.right + 8
    }
  }, [viewed, sans.length])

  const text = (cell: MoveCell) => (notation === 'words' ? sanToWords(cell.san, locale) : cell.san)

  const moveButton = (cell: MoveCell | null, className?: string) => {
    if (!cell) return <span className={cn('px-2 text-ink-400', className)}>…</span>
    const current = cell.ply === viewed
    const bad = marked.has(cell.ply)
    return (
      <button
        type="button"
        onClick={() => onView(cell.ply)}
        aria-current={current ? 'true' : undefined}
        className={cn(
          'moves text-left rounded-[4px] px-2 py-1 text-[17px] leading-snug transition-colors cursor-pointer',
          current ? 'bg-act text-on-act' : bad ? 'text-danger-strong hover:bg-surface-sunken' : 'text-ink-900 hover:bg-surface-sunken',
          className,
        )}
      >
        {text(cell)}
        {bad && <span className={cn('ml-0.5 font-bold', current ? 'text-on-act' : 'text-danger-strong')}>?</span>}
      </button>
    )
  }

  if (rows.length === 0) {
    return <p className="px-3 py-3 text-[17px] text-ink-500">{t.chess.sparring.noMoves}</p>
  }

  return (
    <>
      <ol ref={columnRef} aria-label={t.chess.sparring.moves} className="hidden lg:block h-full overflow-y-auto overscroll-contain">
        {rows.map((row) => (
          <li key={row.number} className="grid grid-cols-[3rem_1fr_1fr] items-stretch border-b border-border-subtle/60">
            <span className="flex items-center justify-center bg-surface-sunken text-[16px] text-ink-500 tabular-nums">{row.number}</span>
            {moveButton(row.white, 'm-0.5')}
            {moveButton(row.black, 'm-0.5')}
          </li>
        ))}
        {result && <li className="py-2 text-center text-[17px] font-semibold text-ink-700">{result}</li>}
      </ol>
      <ol ref={lineRef} aria-label={t.chess.sparring.moves} className="lg:hidden flex items-center gap-0.5 overflow-x-auto whitespace-nowrap px-1 py-1">
        {rows.map((row) => (
          <li key={row.number} className="flex items-center gap-0.5 shrink-0">
            <span className="pl-1 text-[16px] text-ink-500 tabular-nums">{row.number}.</span>
            {moveButton(row.white)}
            {row.black && moveButton(row.black)}
          </li>
        ))}
        {result && <li className="shrink-0 px-2 text-[17px] font-semibold text-ink-700">{result}</li>}
      </ol>
    </>
  )
}

// ◀◀ ◀ ▶ ▶▶ under the list. The arrow keys do the same anywhere on the page.
export function GameNav({ viewed, last, onView }: { viewed: number; last: number; onView: (ply: number) => void }) {
  const { t } = useI18n()
  const g = t.chess.sparring.game
  const buttons = [
    { label: g.first, icon: ChevronsLeft, to: 0, disabled: viewed === 0 },
    { label: g.previous, icon: ChevronLeft, to: Math.max(0, viewed - 1), disabled: viewed === 0 },
    { label: g.next, icon: ChevronRight, to: Math.min(last, viewed + 1), disabled: viewed === last },
    { label: g.last, icon: ChevronsRight, to: last, disabled: viewed === last },
  ]
  return (
    <div className="grid grid-cols-4 gap-1">
      {buttons.map(({ label, icon: Icon, to, disabled }) => (
        <button
          key={label}
          type="button"
          aria-label={label}
          title={label}
          disabled={disabled}
          onClick={() => onView(to)}
          className="flex h-10 items-center justify-center rounded-[6px] text-ink-700 hover:bg-surface-sunken hover:text-ink-900 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <Icon className="h-6 w-6" aria-hidden />
        </button>
      ))}
    </div>
  )
}
