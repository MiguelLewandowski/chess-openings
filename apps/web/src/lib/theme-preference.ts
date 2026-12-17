// Light or dark paper, the reader's choice. Like GitHub, the default follows the operating system;
// picking a side writes a cookie that the root layout reads, so the server already sends
// <html data-theme="dark"> and the first paint has the right colours (no flash, no inline script).
// With "system" there is no attribute and globals.css answers to prefers-color-scheme.
// No React here: the server layout imports the cookie name; the hook lives in ThemeSwitcher.

export type ThemePreference = 'system' | 'light' | 'dark'

export const THEMES: readonly ThemePreference[] = ['system', 'light', 'dark']
export const THEME_COOKIE = 'theme'
// The cookie has no change event; this one tells the other switchers of the tab.
const CHANGE_EVENT = 'chess-openings:theme-change'
const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365

export function parseTheme(value: string | null | undefined): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system'
}

// The value of <html data-theme>: nothing for "system", so the CSS media query decides.
export function themeAttribute(theme: ThemePreference): 'light' | 'dark' | undefined {
  return theme === 'system' ? undefined : theme
}

export function themeCookieValue(theme: ThemePreference): string {
  return `${THEME_COOKIE}=${theme}; path=/; max-age=${ONE_YEAR_IN_SECONDS}; samesite=lax`
}

// The page itself is the source of truth in the browser: the server wrote the attribute and
// setTheme keeps it current.
export function readTheme(): ThemePreference {
  return parseTheme(document.documentElement.dataset.theme)
}

export function subscribeTheme(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => window.removeEventListener(CHANGE_EVENT, onChange)
}

export function setTheme(theme: ThemePreference): void {
  const attribute = themeAttribute(theme)
  const root = document.documentElement
  if (attribute) root.dataset.theme = attribute
  else delete root.dataset.theme
  document.cookie = themeCookieValue(theme)
  window.dispatchEvent(new Event(CHANGE_EVENT))
}
