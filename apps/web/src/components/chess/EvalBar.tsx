'use client'

import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { formatEvaluation, whiteShare, type Evaluation } from '@/lib/eval-bar'

interface EvalBarProps {
  // Null while the first result is being computed.
  evaluation: Evaluation | null
  // The board's orientation: that side's part of the bar grows from the bottom (or the left).
  orientation: 'white' | 'black'
  // Practice: nothing is shown, but the bar keeps its place so the board does not move.
  hidden?: boolean
  className?: string
}

// The engine's evaluation as a white/black split: vertical beside the board on wider screens,
// a thin horizontal strip above it on phones.
export default function EvalBar({ evaluation, orientation, hidden = false, className }: EvalBarProps) {
  const { t } = useI18n()
  const shown = evaluation !== null
  const share = shown ? whiteShare(evaluation) : 50
  const label = evaluation ? formatEvaluation(evaluation) : '…'
  const description = evaluation ? format(t.chess.evalBar.value, { value: label }) : t.chess.evalBar.computing

  const whiteFromStart = orientation === 'white'
  const whiteAhead = share >= 50
  // The number sits on the edge of the side that is better, in that side's own color.
  const labelAtStart = whiteAhead === whiteFromStart

  return (
    <div
      role={hidden ? undefined : 'img'}
      aria-label={hidden ? undefined : description}
      aria-hidden={hidden || undefined}
      title={hidden ? undefined : description}
      className={cn('flex w-full sm:w-11 shrink-0', hidden && 'invisible', className)}
    >
      <div className="flex sm:hidden items-center gap-2 w-full">
        <div className="relative h-2 flex-1 rounded-full overflow-hidden ring-1 ring-border-default bg-piece-black">
          <div
            className={cn(
              'absolute inset-y-0 bg-piece-white motion-safe:transition-[width] duration-700 ease-out',
              whiteFromStart ? 'left-0' : 'right-0',
            )}
            style={{ width: `${share}%` }}
          />
        </div>
        <span
          className={cn(
            'w-12 text-right font-sans text-caption font-semibold tabular-nums',
            shown ? 'text-ink-700' : 'text-ink-400',
          )}
        >
          {label}
        </span>
      </div>

      <div className="hidden sm:block relative w-full rounded-[8px] overflow-hidden ring-1 ring-border-default bg-piece-black">
        <div
          className={cn(
            'absolute inset-x-0 bg-piece-white motion-safe:transition-[height] duration-700 ease-out',
            whiteFromStart ? 'bottom-0' : 'top-0',
          )}
          style={{ height: `${share}%` }}
        />
        <span
          className={cn(
            'absolute inset-x-0 text-center font-sans text-caption font-bold tabular-nums leading-none',
            !shown ? 'top-1/2 -translate-y-1/2 text-ink-400' : labelAtStart ? 'bottom-1.5' : 'top-1.5',
            shown && (whiteAhead ? 'text-piece-black' : 'text-piece-white'),
          )}
        >
          {label}
        </span>
      </div>
    </div>
  )
}
