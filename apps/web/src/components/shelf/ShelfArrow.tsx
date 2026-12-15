import { cn } from '@/lib/cn'

// The round arrow that moves a row of books, on the landing's carousel and on a library shelf.
export function ShelfArrow({
  label,
  direction,
  onClick,
  disabled = false,
}: {
  label: string
  direction: -1 | 1
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-[6px] bg-surface-card text-ink-900',
        'shadow-[inset_0_0_0_1px_var(--color-border-strong)] cursor-pointer transition-[transform,background-color] duration-150 ease-out hover:bg-surface-raised active:translate-y-px',
        'disabled:cursor-default disabled:opacity-40 disabled:active:translate-y-0',
      )}
    >
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={direction < 0 ? 'M15 18l-6-6 6-6' : 'M9 6l6 6-6 6'} />
      </svg>
    </button>
  )
}
