import { isGuestEmail } from '@chess-openings/domain'

// Signing up or logging in from a guest session sends the guest's token along: the API then
// turns the guest into the new account, or folds its progress into the existing one.
export function guestTokenOf(session: { email: string; apiToken: string } | null): string | undefined {
  return session && isGuestEmail(session.email) ? session.apiToken : undefined
}

// Where the "page not found" screen sends people: the dashboard needs a session.
export function notFoundHome(loggedIn: boolean): '/painel' | '/' {
  return loggedIn ? '/painel' : '/'
}

// The token of a reset link, as it came in the query string. Anything odd becomes empty and
// the page shows the "link invalid" message instead of a form doomed to fail.
export function resetTokenFrom(value: string | string[] | undefined): string {
  if (typeof value !== 'string') return ''
  const token = value.trim()
  return token.length > 0 && token.length <= 200 ? token : ''
}
