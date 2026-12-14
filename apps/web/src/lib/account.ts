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
