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
        'pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-(--wall-rule) bg-(--wall) text-ink-900',
        'shadow-[0_2px_8px_-4px_rgba(40,22,8,.35)] cursor-pointer transition-transform duration-150 ease-out active:scale-[.94]',
        'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--gold)',
        'disabled:cursor-default disabled:opacity-40 disabled:active:scale-100',
      )}
    >
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={direction < 0 ? 'M15 18l-6-6 6-6' : 'M9 6l6 6-6 6'} />
      </svg>
    </button>
  )
}
