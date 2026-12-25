import { cn } from '@/lib/cn'
import { SYMBOL_PATH, SYMBOL_SMALL_PATH } from './brand-paths'

// `wood`: the logo set on walnut (the shell's menu, the public header).
export type BrandTone = 'paper' | 'wood'
export const BRAND_TONE: Record<BrandTone, string> = {
  paper: 'fill-ink-900',
  wood: 'fill-on-wood',
}

// The seal alone, for tight spots. In a file apart from the logo, so the shelf's books do not bring
// the curves of the name along. `small` is the cut drawn for 24px and below (bigger book, thicker
// walls), so the door still reads as a book and not as a smudge.
export function BrandSymbol({
  className,
  label = 'Casa Philidor',
  tone = 'paper',
  small = false,
}: {
  className?: string
  label?: string
  tone?: BrandTone
  small?: boolean
}) {
  return (
    <svg
      viewBox="0 0 256 256"
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className={cn('h-8 w-8 shrink-0', BRAND_TONE[tone], className)}
    >
      <path fillRule="evenodd" d={small ? SYMBOL_SMALL_PATH : SYMBOL_PATH} />
    </svg>
  )
}
