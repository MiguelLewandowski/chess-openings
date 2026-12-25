// Runs before every page: no imports, so it stays a few lines of JavaScript.

export const BROWSER_ERROR_PATH = '/registro-de-erro'
const MAX_PER_PAGE_LOAD = 5

const RELOADED_KEY = 'casa.recarregou'
// A second failure this soon after the reload means the reload did not solve it.
const JUST_RELOADED_MS = 60_000

const told = new Set<string>()

export function tellServer(error: unknown, at = ''): void {
  // With a digest, the failure happened on the server, which already told it.
  if ((error as { digest?: unknown } | null)?.digest || !navigator.onLine) return
  const { name, message, stack } = error instanceof Error ? error : { name: 'Error', message: String(error), stack: undefined }
  const key = `${name} ${message}`
  if (told.has(key) || told.size >= MAX_PER_PAGE_LOAD) return
  told.add(key)
  // Only the page's own address goes, and the server keeps the route instead of it.
  navigator.sendBeacon(
    BROWSER_ERROR_PATH,
    JSON.stringify({ pathname: location.pathname, kind: name, message: message.slice(0, 1_000), stack: (stack || at).slice(0, 3_000) }),
  )
}

// A page left open across a deploy asks for files that are gone.
export function isMissingFile(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return error.name === 'ChunkLoadError' || /loading (css )?chunk|failed to load chunk|dynamically imported module|importing a module script failed/i.test(error.message)
}

function justReloaded(now: number): boolean {
  const at = Number(sessionStorage.getItem(RELOADED_KEY))
  return at > 0 && now - at < JUST_RELOADED_MS
}

// True when the page is on its way to a fresh copy of itself: once, and never without a connection.
export function reloadForMissingFile(error: unknown, now = Date.now()): boolean {
  if (!isMissingFile(error) || !navigator.onLine) return false
  try {
    if (justReloaded(now)) return false
    sessionStorage.setItem(RELOADED_KEY, String(now))
  } catch {
    // Without a place to remember the reload, it could go on for ever.
    return false
  }
  location.reload()
  return true
}

// Something failed outside the pages' own drawing: a click, a timer, a promise. The page is still
// there, perhaps with a game on it, so nothing reloads. A missing file counts only after a reload.
export function onWindowError(error: unknown, at?: string): void {
  try {
    if (isMissingFile(error) && !justReloaded(Date.now())) return
    tellServer(error, at)
  } catch {
    // Watching the page never breaks it.
  }
}
