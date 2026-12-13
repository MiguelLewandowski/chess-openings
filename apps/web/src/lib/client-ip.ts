// The API limits requests per visitor, but every API call leaves from this server. So each call
// carries the visitor's IP plus a secret shared with the API, which trusts the IP only when the
// secret matches (apps/api/src/common/client-ip-throttler.guard.ts).
export const CLIENT_IP_HEADER = 'x-client-ip'
export const CLIENT_IP_SECRET_HEADER = 'x-client-ip-secret'

// Resolved per call, like the session secret: `next build` runs without the environment.
export function clientIpSecret(): string {
  const secret = process.env.CLIENT_IP_SECRET
  if (secret) return secret
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Missing required environment variable CLIENT_IP_SECRET. It must match the value used by the API.')
  }
  return 'chess-dev-client-ip-secret'
}

interface HeaderReader {
  get(name: string): string | null
}

/**
 * The visitor's IP as the hosting proxy reports it. X-Real-IP is set by the proxy itself; in
 * X-Forwarded-For only the last entry is the proxy's own (the ones before it come from the
 * client and can be forged).
 */
export function clientIpFrom(headers: HeaderReader): string | null {
  const real = headers.get('x-real-ip')?.trim()
  if (real) return real
  const forwarded = headers
    .get('x-forwarded-for')
    ?.split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  return forwarded?.length ? forwarded[forwarded.length - 1] : null
}
