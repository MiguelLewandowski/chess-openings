import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { tallyGroups } from '@/lib/today-plan'
import type { Cloth } from '@/lib/bookshelf'

// The study notebook's pieces (styles in globals.css, "The study notebook"). The dashboard and
// a course's index use the ruled sheet; the lesson uses plain paper.

export function NotebookSheet({
  children,
  ruled = true,
  className,
  as: Tag = 'article',
}: {
  children: ReactNode
  ruled?: boolean
  className?: string
  as?: 'article' | 'section' | 'div'
}) {
  return <Tag className={cn(ruled ? 'nb-sheet' : 'nb-plain', className)}>{children}</Tag>
}

// Text on the ruled sheet is written on its rules, a ruling of 36px: the sheet starts at `pt-8`,
// the lines are `leading-9`, and whatever is not text takes whole lines, its margins included.
export const RULED_SHEET = 'pt-8 pb-9'

// The page's sentence. Its last line stands on a rule: on a phone each line has its own; from `sm`
// up one line of the larger type takes two of the sheet's (two lines take three: `sm:pt-0`).
export function SheetTitle({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <h1 id={id} className={cn('-mt-1.5 pb-1.5 font-display text-[34px] font-medium leading-9 tracking-[-0.015em] text-ink-900 text-balance sm:-mt-px sm:pb-px sm:pt-[18px] sm:text-[46px] sm:leading-[54px]', className)}>
      {children}
    </h1>
  )
}

// The page's button and what goes beside it. The words beside it stand on a rule too.
export function SheetAction({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col gap-x-6 max-sm:*:first:my-3 sm:my-[30px] sm:h-12 sm:flex-row sm:items-center', className)}>{children}</div>
}

// A to-do box drawn in pen; ticked when done. Decorative: the row says done in words.
export function CheckBox({ done = false, className }: { done?: boolean; className?: string }) {
  return <span aria-hidden className={cn('nb-check', className)} data-done={done ? '' : undefined} />
}

// A small label in the margin's red ("Na margem", "A que mais escapou"). The text sits in an
// inner span: the global heading rule (unlayered) would otherwise repaint it in ink.
export function MarginLabel({ children, as: Tag = 'h2', className, id }: { children: ReactNode; as?: 'h2' | 'h3' | 'p'; className?: string; id?: string }) {
  return (
    <Tag id={id} className={className}>
      <span className="nb-label">{children}</span>
    </Tag>
  )
}

// Something taped onto the page: a note, a board.
export function Taped({ children, tilt = -2, className }: { children: ReactNode; tilt?: number; className?: string }) {
  return (
    <div className={cn('nb-tape', className)} style={{ transform: `rotate(${tilt}deg)` }}>
      {children}
    </div>
  )
}

// Days counted in tally marks, bundles of five; past `max` the rest is written as "+N".
export function Tally({ count, label, more, max = 30, className }: { count: number; label: string; more?: (hidden: number) => string; max?: number; className?: string }) {
  const { groups, hidden } = tallyGroups(count, max)
  return (
    <div role="img" aria-label={label} className={cn('nb-tally', className)}>
      {groups.map((size, index) => (
        <span key={index} className="nb-tally-group" data-five={size === 5 ? '' : undefined}>
          {Array.from({ length: size }, (_, mark) => (
            <i key={mark} />
          ))}
        </span>
      ))}
      {hidden > 0 && more && <span className="nb-ink text-body">{more(hidden)}</span>}
    </div>
  )
}

// Progress shaded in pencil.
export function PencilProgress({ value, label, className }: { value: number; label: string; className?: string }) {
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <span
      className={cn('nb-pencil', className)}
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${clamped}%` }} />
    </span>
  )
}

// The literal class per cloth, so Tailwind finds every one of them in the source.
const CLOTH_CLASS: Record<Cloth, string> = {
  green: 'bg-cloth-green',
  wine: 'bg-cloth-wine',
  navy: 'bg-cloth-navy',
  plum: 'bg-cloth-plum',
  slate: 'bg-cloth-slate',
  walnut: 'bg-cloth-walnut',
  ochre: 'bg-cloth-ochre',
}

// The cloth tab of a notebook: the course's color from the shop.
export function ClothTab({ cloth, className }: { cloth: Cloth; className?: string }) {
  return <span aria-hidden className={cn('nb-cloth', CLOTH_CLASS[cloth], className)} />
}
