import { cn } from '@/lib/cn'

// The daily goal as a ring that closes. Reached, it turns to the reward colour and gets a
// check: the colour says it even with animations off.
export function GoalRing({
  ratio,
  size = 40,
  stroke = 4,
  label,
  className,
  trackClassName = 'stroke-surface-sunken',
  children,
}: {
  ratio: number
  size?: number
  stroke?: number
  label: string
  className?: string
  // The empty part of the ring; on walnut it needs a lighter stroke than the paper's recess.
  trackClassName?: string
  children?: React.ReactNode
}) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const done = ratio >= 1
  const clamped = Math.max(0, Math.min(1, ratio))

  return (
    <span role="img" aria-label={label} className={cn('relative inline-flex shrink-0 items-center justify-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className={trackClassName} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill={done ? 'var(--color-reward-soft)' : 'none'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
          className={cn('habit-arc', done ? 'stroke-reward' : 'stroke-accent')}
        />
      </svg>
      <span aria-hidden className="absolute inset-0 flex items-center justify-center">
        {children}
      </span>
    </span>
  )
}
