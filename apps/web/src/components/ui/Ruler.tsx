import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/cn'

// The ruler of identity 6: one tick per unit (a book's lessons), the part done filled in ink;
// brass (`gain`) only for what is earned (XP, the level). The
// legend under it reads left and right ("5 de 16 lições" · "ontem"). Ticks are only drawn up to 40
// units, past that they would blur into a stripe.
export function Ruler({
  value,
  total,
  label,
  gain = false,
  thin = false,
  start,
  end,
  className,
}: {
  value: number
  total: number
  // The progress bar's accessible name.
  label: string
  gain?: boolean
  thin?: boolean
  start?: ReactNode
  end?: ReactNode
  className?: string
}) {
  const max = Math.max(1, total)
  const share = Math.min(1, Math.max(0, value / max))
  const style = { '--n': Math.min(max, 40) } as CSSProperties
  return (
    <div className={cn('ruler', thin && 'ruler-thin', className)} style={style}>
      <span className="ruler-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}>
        <span data-gain={gain || undefined} style={{ width: `${share * 100}%` }} />
      </span>
      {(start || end) && (
        <span className="flex justify-between gap-2 font-sans text-caption tabular-nums text-ink-700 [&_b]:font-semibold [&_b]:text-ink-900">
          <span>{start}</span>
          {end && <span className="text-right">{end}</span>}
        </span>
      )}
    </div>
  )
}
