import type { Notebook } from '@chess-openings/domain'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { cn } from '@/lib/cn'
import { countText } from '@/lib/pawn'

// The one count of a course: "2 damas, 5 a caminho". Nothing before the first pawn leaves home.
export function PawnCount({ count, t, locale, className }: { count: Notebook['count']; t: Messages['pawn']['count']; locale: Locale; className?: string }) {
  const text = countText(count, t, locale)
  return text && <p className={cn('font-display text-ink-900', className)}>{text}</p>
}
