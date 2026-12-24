'use client'

import { usePathname } from 'next/navigation'
import { Languages } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useI18n } from '@/i18n/client'
import { LOCALE_NAME, LOCALES, isLocale } from '@/i18n/locales'
import { switchLocalePath } from '@/i18n/negotiate'

// The language picker: a native select (the phone opens its own list) under a compact face,
// the icon and the code (only the icon when `compact`, as in the collapsed sidebar). Choosing goes to the same page under /en, /es or /pt; the proxy saves
// the choice in a cookie before serving it, so the next pages stay in that language.
export function LanguageSwitcher({
  className,
  compact = false,
  narrow = false,
  tone = 'paper',
}: {
  className?: string
  compact?: boolean
  // Half of the rail's row, beside the theme.
  narrow?: boolean
  // `wood`: on the walnut of the menu.
  tone?: 'paper' | 'wood'
}) {
  const { locale, t } = useI18n()
  const pathname = usePathname()

  return (
    <label
      className={cn(
        'relative inline-flex items-center gap-1.5 rounded-[6px] text-caption font-semibold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--focus)',
        tone === 'wood'
          ? 'text-on-wood-muted hover:bg-white/10 hover:text-on-wood'
          : 'text-ink-600 hover:bg-surface-sunken hover:text-ink-900',
        narrow ? 'h-11 w-8 justify-center' : compact ? 'h-11 w-11 justify-center' : 'h-8 px-2',
        className,
      )}
      title={t.common.language.choose}
    >
      <Languages aria-hidden className="h-4 w-4" />
      {!compact && !narrow && <span aria-hidden>{locale.toUpperCase()}</span>}
      <select
        aria-label={t.common.language.label}
        value={locale}
        onChange={(event) => {
          const next = event.target.value
          // A full load on purpose: the root layout reads the language on the server, and a client
          // navigation would keep the layout already rendered in the old one.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          if (isLocale(next)) window.location.assign(`${switchLocalePath(pathname, next)}${window.location.search}`)
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {LOCALES.map((each) => (
          <option key={each} value={each} lang={each}>
            {LOCALE_NAME[each]}
          </option>
        ))}
      </select>
    </label>
  )
}
