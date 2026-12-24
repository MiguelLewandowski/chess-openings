import type { Notebook } from '@chess-openings/domain'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { cn } from '@/lib/cn'

// The one count of a course: "2 damas, 5 a caminho". Nothing before the first pawn leaves home.
export function PawnCount({ count, t, locale, className }: { count: Notebook['count']; t: Messages['pawn']['count']; locale: Locale; className?: string }) {
  const { queens, onTheWay } = count
  if (queens === 0 && onTheWay === 0) return null
  return (
    <p className={cn('font-display text-ink-900', className)}>
      {[queens > 0 && plural(locale, queens, t.queens), onTheWay > 0 && format(t.onTheWay, { count: formatNumber(locale, onTheWay) })].filter(Boolean).join(', ')}
    </p>
  )
}
