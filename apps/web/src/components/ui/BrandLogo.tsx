import { cn } from '@/lib/cn'
import { BRAND_TONE, type BrandTone } from './BrandSymbol'
import { LOCKUP_WIDTH, SYMBOL_PATH } from './brand-paths'
import { WORDMARK_PATH } from './brand-wordmark'

// The Casa Philidor logo, "Porta-livro" (docs/estudio/marca/logo-porta-livro.md): a round
// ex-libris seal with a rook whose door is an open book, and the name in EB Garamond SemiBold
// converted to curves. One ink only: the ink token on paper, the cream token on walnut, so both
// follow the light and dark themes.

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
    <svg viewBox={`0 0 ${LOCKUP_WIDTH} 256`} role="img" aria-label="Casa Philidor" className={cn('h-9 w-auto shrink-0', BRAND_TONE[tone], className)}>
      {LOCKUP}
    </svg>
  )
}
