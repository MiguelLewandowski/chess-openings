import { apiBase } from './api-base'
import type { AuthResponse } from './api-client'
import { CLIENT_IP_HEADER, CLIENT_IP_SECRET_HEADER, clientIpFrom, clientIpSecret } from './client-ip'
import { SESSION_COOKIE, decrypt, sessionCookie, tokenLife, type SessionPayload } from './session'
import { sessionOf } from './session-of'

// A session used to end a fixed week after it began, even for someone studying every day: a guest,
// who has no password to come back with, lost everything. So the first page opened on a day trades
// the API's token for a fresh one. Sessions left unused still end by themselves.
const RENEW_AFTER_S = 24 * 60 * 60
// The page waits for this once a day; an API slower than this is asked again on the next page.
const TIMEOUT_MS = 2_000

export function needsRenewal(apiToken: string, now: Date = new Date()): boolean {
  return now.getTime() / 1000 - tokenLife(apiToken, now).issuedAt >= RENEW_AFTER_S
}

interface PageRequest {
  method: string
  headers: Headers
  cookies: { get(name: string): { value: string } | undefined }
}

// The cookie to set on the answer, or null when there is nothing to renew. Never throws: with the
// old session still valid, a failed renewal is no reason to fail the page.
export async function renewedSessionCookie(request: PageRequest, now: Date = new Date()) {
  // Only a page opened by the student. The router's background requests run in parallel with
  // sign-in and sign-out, and a late answer to one of them would bring the old session back.
  if (request.method !== 'GET' || request.headers.get('sec-fetch-dest') !== 'document') return null
  const value = request.cookies.get(SESSION_COOKIE)?.value
  if (!value) return null

  try {
    const session: SessionPayload = await decrypt(value)
    if (!needsRenewal(session.apiToken, now)) return null

    const headers = new Headers({ Authorization: `Bearer ${session.apiToken}` })
    const ip = clientIpFrom(request.headers)
    if (ip) {
      headers.set(CLIENT_IP_HEADER, ip)
      headers.set(CLIENT_IP_SECRET_HEADER, clientIpSecret())
    }
    const res = await fetch(`${apiBase()}/auth/renew`, { method: 'POST', headers, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!res.ok) return null
    return await sessionCookie(sessionOf((await res.json()) as AuthResponse))
  } catch {
    return null
  }
}
