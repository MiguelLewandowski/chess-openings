// Whether the desktop sidebar is collapsed to the icon rail. The browser keeps the choice in
// localStorage; a cookie mirrors it so the server renders the same width on the first paint
// (without it, a collapsed sidebar would open wide and snap shut after hydration).
// No React here: the server layout imports the cookie name, and the hook lives in AppShell.

export const SIDEBAR_COOKIE = 'sidebar-collapsed'
const STORAGE_KEY = 'chess-openings:sidebar-collapsed'
// The `storage` event only reaches other tabs; this one tells the components of this tab.
const CHANGE_EVENT = 'chess-openings:sidebar-change'
const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365

export function parseSidebarCollapsed(value: string | null | undefined): boolean | null {
  if (value === '1') return true
  if (value === '0') return false
  return null
}

export function sidebarCookieValue(collapsed: boolean): string {
  return `${SIDEBAR_COOKIE}=${collapsed ? '1' : '0'}; path=/; max-age=${ONE_YEAR_IN_SECONDS}; samesite=lax`
}

interface KeyPress {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  target: { tagName?: string; isContentEditable?: boolean } | null
}

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

// `[` like Linear. The lesson already uses the arrows, so `[` does not compete with the board.
// AltGr arrives as Ctrl+Alt on Windows, and it is how several layouts type `[`.
export function isSidebarShortcut(event: KeyPress): boolean {
  if (event.key !== '[') return false
  if (event.metaKey) return false
  if (event.ctrlKey && !event.altKey) return false
  const target = event.target
  if (target && (target.isContentEditable || TYPING_TAGS.has(target.tagName ?? ''))) return false
  return true
}

// Used when storage is blocked (private mode): the choice holds until reload.
let unsavedCollapsed: boolean | null = null

export function readSidebarCollapsed(): boolean | null {
  try {
    return parseSidebarCollapsed(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return unsavedCollapsed
  }
}

export function subscribeSidebar(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

export function setSidebarCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0')
  } catch {
    unsavedCollapsed = collapsed
  }
  document.cookie = sidebarCookieValue(collapsed)
  window.dispatchEvent(new Event(CHANGE_EVENT))
}
