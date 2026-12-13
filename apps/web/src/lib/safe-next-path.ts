// Where to go after signing in, taken from the page that asked. Only a path inside this site:
// anything else ("//evil.com", "https://...") would turn the sign-in into an open redirect.
const INTERNAL_PATH = /^\/(?!\/)[A-Za-z0-9\-_/]*$/

export function safeNextPath(next: unknown, fallback = '/openings'): string {
  return typeof next === 'string' && INTERNAL_PATH.test(next) ? next : fallback
}
