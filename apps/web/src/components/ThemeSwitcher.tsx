'use client'

import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useI18n } from '@/i18n/client'
import { THEMES, parseTheme, readTheme, setTheme, subscribeTheme, type ThemePreference } from '@/lib/theme-preference'

// What the server read from the cookie, so the first render (and hydration) already shows the
// right icon; after that the page's own data-theme is the source.
const InitialTheme = createContext<ThemePreference>('system')

export function ThemeProvider({ initial, children }: { initial: ThemePreference; children: ReactNode }) {
  return <InitialTheme.Provider value={initial}>{children}</InitialTheme.Provider>
}

const ICON: Record<ThemePreference, LucideIcon> = { system: Monitor, light: Sun, dark: Moon }

// Light, dark or the device's mode. Same face as the LanguageSwitcher: a native select (the phone
// opens its own list) under the icon of the current choice. `withLabel` adds the choice's name
// (the profile page); `narrow` is half of the rail's row, beside the language.
export function ThemeSwitcher({
  className,
  tone = 'paper',
  withLabel = false,
  narrow = false,
}: {
  className?: string
  // `wood`: on the walnut of the menu and of the public header.
  tone?: 'paper' | 'wood'
  withLabel?: boolean
  narrow?: boolean
}) {
  const { t } = useI18n()
  const initial = useContext(InitialTheme)
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => initial)
  const Icon = ICON[theme]
  const text = t.common.theme

  return (
    <label
      className={cn(
        'relative inline-flex shrink-0 items-center gap-1.5 rounded-[6px] text-caption font-semibold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--focus)',
        tone === 'wood'
          ? 'text-on-wood-muted hover:bg-white/10 hover:text-on-wood'
          : 'text-ink-600 hover:bg-surface-sunken hover:text-ink-900',
        narrow ? 'h-11 w-8 justify-center' : withLabel ? 'h-8 px-2' : 'h-9 w-9 justify-center',
        className,
      )}
      title={text.choose}
    >
      <Icon aria-hidden className="h-4 w-4" strokeWidth={1.8} />
      {withLabel && <span aria-hidden>{text.options[theme]}</span>}
      <select
        aria-label={text.label}
        value={theme}
        onChange={(event) => setTheme(parseTheme(event.target.value))}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {THEMES.map((each) => (
          <option key={each} value={each}>
            {text.options[each]}
          </option>
        ))}
      </select>
    </label>
  )
}
