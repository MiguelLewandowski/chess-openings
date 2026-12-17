import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

// Horizontal padding shared by the header and the body, so their content lines up at every
// breakpoint. Pages use the full width of the shell; each one limits the width of what reads
// better narrow (a form, a lesson path) instead of capping the whole page.
const GUTTER = 'px-4 sm:px-6 lg:px-8 2xl:px-10'

// Sticky bar at the top of a page. Below `lg` the shell shows its own 56px menu bar, so the
// header sticks right under it. `sticky={false}` is for screens that need the height more than
// the bar (the lesson: on a phone two stacked bars hid the top of the board while playing).
export function PageHeader({
  children,
  className,
  sticky = true,
}: {
  children: ReactNode
  className?: string
  sticky?: boolean
}) {
  return (
    <header
      className={cn(
        'z-20 border-b border-border-subtle bg-surface-card/90 backdrop-blur-md',
        sticky ? 'sticky top-14 lg:top-0' : 'relative',
      )}
    >
      <div className={cn(GUTTER, 'min-h-14 sm:min-h-16 py-2 sm:py-2.5 flex items-center justify-between gap-3 sm:gap-4', className)}>
        {children}
      </div>
    </header>
  )
}

// Page content. It is a size container, so layouts respond to the space the page actually has
// (the sidebar and side columns take part of the viewport) via @-variants. `className` goes
// on an inner element: a container query never matches the container itself, so @-variants
// placed on <main> would silently never apply.
// `compact`: the screens with a board (lesson, puzzles). On a computer they keep 16px around the
// page, as Lichess and Chess.com do, so the board can take the room a wider margin would waste.
export function PageBody({ children, className, compact = false }: { children: ReactNode; className?: string; compact?: boolean }) {
  return (
    <main className={cn('@container', compact ? 'px-4 sm:px-6 lg:px-4 py-3 sm:py-6 lg:py-4' : cn(GUTTER, 'py-6 sm:py-8'))}>
      <div className={className}>{children}</div>
    </main>
  )
}

export function PageTitle({ children, subtitle }: { children: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="min-w-0">
      <h1 className="font-display font-semibold text-body sm:text-sub text-ink-900 truncate">
        {children}
      </h1>
      {subtitle && <p className="text-caption text-ink-500 font-medium truncate">{subtitle}</p>}
    </div>
  )
}
