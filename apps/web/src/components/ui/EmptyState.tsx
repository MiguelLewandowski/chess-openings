import { cn } from '@/lib/cn'
import type { ReactNode } from 'react'

interface EmptyStateProps {
  // Accepted for compatibility; the page speaks through its title, not a drawing.
  icon?: ReactNode
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
}

export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-start justify-center py-20 px-4 max-w-lg mx-auto', className)}>
      <h2 className="font-display text-[30px] font-semibold text-ink-900 leading-tight mb-2">{title}</h2>
      {description && (
        <div className="text-ink-600 mb-6 leading-relaxed text-[17px]">{description}</div>
      )}
      {action}
    </div>
  )
}
