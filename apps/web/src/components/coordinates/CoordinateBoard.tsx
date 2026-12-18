'use client'

import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { CoordinateQuestion, CoordinateSide } from '@chess-openings/domain'
import { boardSquares, stepSquare } from '@/lib/safety-board'
import { edgeLabels, isLit } from '@/lib/coordinates'
import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'

export type CoordinateMark = 'right' | 'wrong'

// An empty board of 64 real buttons with the letters below and the numbers on the side, always
// visible: reading them is the lesson. `lit` paints a column, a row or a square (the question of
// "say the name", or what a right answer named); `blink` pulses the right one as a hint.
export function CoordinateBoard({
  orientation,
  onSquare,
  lit = null,
  blink = null,
  marks,
  disabled = false,
  litLabel = true,
}: {
  orientation: CoordinateSide
  onSquare?: (square: string) => void
  lit?: CoordinateQuestion | null
  blink?: CoordinateQuestion | null
  marks?: ReadonlyMap<string, CoordinateMark>
  disabled?: boolean
  // Also mark the letter or number of the lit line. Off while the student must name it.
  litLabel?: boolean
}) {
  const { t } = useI18n()
  const squares = useMemo(() => boardSquares(orientation), [orientation])
  const labels = useMemo(() => edgeLabels(orientation), [orientation])
  const [focus, setFocus] = useState(() => (orientation === 'white' ? 'e4' : 'd5'))
  const buttons = useRef(new Map<string, HTMLButtonElement>())

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, square: string) => {
    const next = stepSquare(square, event.key, orientation)
    if (next === square) return
    event.preventDefault()
    setFocus(next)
    buttons.current.get(next)?.focus()
  }

  const labelTone = (active: boolean) => (active && litLabel ? 'text-accent font-bold' : 'text-ink-700 font-semibold')

  return (
    <div className="grid grid-cols-[1.4rem_minmax(0,1fr)] grid-rows-[auto_1.6rem] gap-x-1">
      <div aria-hidden className="grid grid-rows-8 py-1 sm:py-1.5 text-center text-[16px] tabular-nums">
        {labels.ranks.map((rank) => (
          <span key={rank} className={cn('flex items-center justify-center', labelTone(lit?.kind === 'rank' && lit.target === rank))}>
            {rank}
          </span>
        ))}
      </div>
      <div className="rounded-[10px] bg-(--board-frame) p-1 sm:p-1.5 shadow-(--shadow-board)">
        <div role="group" aria-label={t.coordinates.board} className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-[7px]">
          {squares.map((square, i) => {
            const dark = (Math.floor(i / 8) + (i % 8)) % 2 === 1
            const mark = marks?.get(square)
            const pulsing = isLit(square, blink)
            return (
              <button
                key={square}
                ref={(el) => {
                  if (el) buttons.current.set(square, el)
                  else buttons.current.delete(square)
                }}
                type="button"
                data-square={square}
                tabIndex={square === focus ? 0 : -1}
                aria-label={square}
                aria-disabled={disabled}
                onFocus={() => setFocus(square)}
                onKeyDown={(event) => onKeyDown(event, square)}
                onClick={() => {
                  if (!disabled) onSquare?.(square)
                }}
                className={cn(
                  'relative block min-h-0 min-w-0 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-(--focus)',
                  dark ? 'bg-(--board-dark)' : 'bg-(--board-light)',
                  !disabled && 'cursor-pointer hover:brightness-95',
                )}
              >
                {isLit(square, lit) && <span aria-hidden className="absolute inset-0 bg-accent/40" />}
                {pulsing && <span aria-hidden className="absolute inset-[8%] animate-pulse rounded-[4px] border-4 border-reward bg-reward/30" />}
                {mark === 'right' && <span aria-hidden className="absolute inset-[10%] rounded-full border-4 border-accent bg-accent/25" />}
                {mark === 'wrong' && <span aria-hidden className="absolute inset-[10%] rounded-full border-4 border-dashed border-margin-ink" />}
              </button>
            )
          })}
        </div>
      </div>
      <span aria-hidden />
      <div aria-hidden className="grid grid-cols-8 px-1 sm:px-1.5 text-center text-[16px]">
        {labels.files.map((file) => (
          <span key={file} className={cn('flex items-center justify-center', labelTone(lit?.kind === 'file' && lit.target === file))}>
            {file}
          </span>
        ))}
      </div>
    </div>
  )
}
