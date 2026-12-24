import { cn } from '@/lib/cn'
import { LOCKUP_WIDTH, SYMBOL_PATH, SYMBOL_SMALL_PATH, WORDMARK_PATH } from './brand-paths'

// The Casa Philidor logo, "Porta-livro" (docs/estudio/marca/logo-porta-livro.md): a round
// ex-libris seal with a rook whose door is an open book, and the name in EB Garamond SemiBold
// converted to curves. One ink only: the ink token on paper, the cream token on walnut, so both
// follow the light and dark themes.

// `wood`: the logo set on walnut (the shell's menu, the public header).
export type BrandTone = 'paper' | 'wood'
const TONE: Record<BrandTone, string> = {
  paper: 'fill-ink-900',
  wood: 'fill-on-wood',
}

// The drawing of the name, once: the logos of a page share this element, so the page's data carries
// the 7 KB of curves one time instead of one per logo.
const LOCKUP = (
  <>
    <path fillRule="evenodd" d={SYMBOL_PATH} />
    <path d={WORDMARK_PATH} />
  </>
)

// Horizontal: header, login, footer. Below 32px tall, use BrandSymbol instead.
export function BrandLogo({ className, tone = 'paper' }: { className?: string; tone?: BrandTone }) {
  return (
    <svg viewBox={`0 0 ${LOCKUP_WIDTH} 256`} role="img" aria-label="Casa Philidor" className={cn('h-9 w-auto shrink-0', TONE[tone], className)}>
      {LOCKUP}
    </svg>
  )
}

// The seal alone, for tight spots. `small` is the cut drawn for 24px and below (bigger book,
// thicker walls), so the door still reads as a book and not as a smudge.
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
      className={cn('h-8 w-8 shrink-0', TONE[tone], className)}
    >
      <path fillRule="evenodd" d={small ? SYMBOL_SMALL_PATH : SYMBOL_PATH} />
    </svg>
  )
}
