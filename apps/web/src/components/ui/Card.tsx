import { cn } from '@/lib/cn'
import type { HTMLAttributes } from 'react'

export type CardElevation = 'flat' | 'raised' | 'elevated'

// A sheet of paper (identity 6): square corners and a paper shadow instead of a border; the
// elevated one is a small stack of sheets.
const elevations: Record<CardElevation, string> = {
  flat:     'border border-border-subtle',
  raised:   'shadow-(--shadow-paper)',
  elevated: 'shadow-(--shadow-stack)',
}

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevation?: CardElevation
  accent?: boolean
}

export function Card({ elevation = 'raised', accent, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'bg-surface-card rounded-[3px]',
        elevations[elevation],
        accent && 'border-t-2 border-t-accent',
        className,
      )}
      {...props}
    />
  )
}
