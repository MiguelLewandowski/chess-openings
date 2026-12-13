// Where to go after signing in, taken from the page that asked. Only a path inside this site:
// anything else ("//evil.com", "https://...") would turn the sign-in into an open redirect.
const INTERNAL_PATH = /^\/(?!\/)[A-Za-z0-9\-_/]*$/

export function safeNextPath(next: unknown, fallback = '/openings'): string {
  return typeof next === 'string' && INTERNAL_PATH.test(next) ? next : fallback
}

// The login page for a visitor without a session, remembering the page they opened (a course
// shared by link) so signing in, or entering as a guest, lands back on it.
export function loginPathFor(pathname: string | null | undefined): string {
  const next = safeNextPath(pathname, '')
  return next ? `/login?next=${encodeURIComponent(next)}` : '/login'
}
