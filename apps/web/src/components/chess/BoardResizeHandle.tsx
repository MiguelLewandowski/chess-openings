'use client'

import { useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import {
  BOARD_SIZE_MIN,
  boardSizeAfterKey,
  boardSizeFromPointer,
  clampBoardSize,
  readBoardSize,
  setBoardSize,
  subscribeBoardSize,
} from '@/lib/board-size'

// Larger than any screen: with it the board's CSS falls back to the largest size that fits.
const UNBOUNDED = '100000px'

// The grip at the board's bottom-right corner, as on Chess.com and Lichess: drag it (mouse or
// touch) to resize the board, double-click it to go back to the automatic size, or focus it and
// use the arrows. It must sit inside the element whose width is the board's side.
// The screen's CSS does the limiting (min of the chosen size and what fits); the handle only
// measures that limit, so the saved value never asks for more than the window had.
export function BoardResizeHandle({ className }: { className?: string }) {
  const { t } = useI18n()
  const m = t.chess.boardSize
  const saved = useSyncExternalStore(subscribeBoardSize, readBoardSize, () => null)
  const handleRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ max: number; last: number | null } | null>(null)
  const [max, setMax] = useState<number | null>(null)

  // The board's side now and the largest it can take in this window: for a moment the scope
  // asks for an unbounded size and reads what the layout gives (a synchronous layout, no paint).
  function measure(): { side: number; max: number } | null {
    const board = handleRef.current?.parentElement
    const scope = handleRef.current?.closest<HTMLElement>('[data-board-scope]')
    if (!board || !scope) return null
    const side = board.getBoundingClientRect().width
    const before = scope.style.getPropertyValue('--board-pref')
    scope.style.setProperty('--board-pref', UNBOUNDED)
    const largest = board.getBoundingClientRect().width
    if (before) scope.style.setProperty('--board-pref', before)
    else scope.style.removeProperty('--board-pref')
    return { side: Math.round(side), max: Math.floor(largest) }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    const measured = measure()
    if (!measured) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { max: measured.max, last: null }
    setMax(measured.max)
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const board = handleRef.current?.parentElement
    if (!drag.current || !board) return
    // The corner is read on every move: a centered layout moves the board as it resizes.
    const rect = board.getBoundingClientRect()
    const size = clampBoardSize(boardSizeFromPointer(rect, { x: event.clientX, y: event.clientY }), drag.current.max)
    drag.current.last = size
    setBoardSize(size, { persist: false })
  }

  function onPointerEnd() {
    const last = drag.current?.last
    drag.current = null
    if (last !== null && last !== undefined) setBoardSize(last)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const measured = measure()
    if (!measured) return
    const next = boardSizeAfterKey(event.key, measured.side, measured.max)
    if (next === null) return
    event.preventDefault()
    setMax(measured.max)
    setBoardSize(next)
  }

  return (
    <div
      ref={handleRef}
      role="slider"
      tabIndex={0}
      aria-label={m.label}
      aria-orientation="horizontal"
      aria-valuemin={BOARD_SIZE_MIN}
      aria-valuemax={max ?? undefined}
      aria-valuenow={saved ?? max ?? undefined}
      aria-valuetext={saved === null ? m.auto : format(m.size, { size: saved })}
      title={m.title}
      data-board-resize
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDoubleClick={() => setBoardSize(null)}
      onKeyDown={onKeyDown}
      className={cn(
        'absolute -right-4 -bottom-4 z-10 h-5 w-5 cursor-nwse-resize touch-none select-none rounded-[5px]',
        // A 36px target for a finger, larger than the 20px grip it draws. It grows toward the board,
        // never past the grip: with the board 16px from the window's bottom, the grip ends at the
        // edge, and anything below it would make the page scroll.
        "before:absolute before:-top-4 before:-left-4 before:right-0 before:bottom-0 before:content-['']",
        'items-center justify-center bg-(--board-frame) text-brass shadow-(--shadow-board)',
        'opacity-70 hover:opacity-100 focus-visible:opacity-100 transition-opacity',
        className,
      )}
    >
      <svg viewBox="0 0 12 12" aria-hidden className="h-3 w-3">
        <path d="M11 3 3 11M11 7 7 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </svg>
    </div>
  )
}
