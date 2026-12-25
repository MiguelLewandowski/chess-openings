// Protection headers of every answer (next.config.ts). Relative imports only: the Next config
// loads this file without the "@/" alias.

import { PLAYER_ORIGINS } from './lesson-video'

// The teacher's video opened inside a lesson, and nothing else, may be framed.
const FRAMES = `frame-src ${PLAYER_ORIGINS.join(' ')}`

// Bodies the browser sends to the server actions. The largest is a batch of 120 mistakes found in
// the student's games, under 20 KB; the API has the same limit (common/configure-app.ts).
export const ACTION_BODY_LIMIT = '64kb'
// What the proxy keeps of a body before the action sees it. Over it Next cuts the body short, so
// it stays above ACTION_BODY_LIMIT: the action refuses the body for its size, not for being cut.
export const PROXY_BODY_LIMIT = '128kb'

export const SECURITY_HEADERS = [
  // The part of the content policy already enforced: no other site may frame the pages, no plugin
  // runs, no <base> changes where the links go and only the video players open inside a page. The full one is `reportOnlyPolicy`, below.
  { key: 'Content-Security-Policy', value: `frame-ancestors 'none'; base-uri 'self'; object-src 'none'; ${FRAMES}` },
  // The same for browsers that do not know frame-ancestors.
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Other sites learn the host the visitor came from, never the address (it can carry a token).
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), usb=()' },
  // The hosting redirects http to https but does not send this. Browsers ignore it over http.
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
]

export const REPORT_ONLY_HEADER = 'Content-Security-Policy-Report-Only'

// The full policy, watched and not enforced yet: the browser prints in the console what it would
// block. Next reads the nonce from this same header on the request and puts it on its scripts.
export function reportOnlyPolicy(nonce: string, { dev = false }: { dev?: boolean } = {}): string {
  return [
    "default-src 'self'",
    // React only needs eval in development, for its error stacks.
    `script-src 'self' 'nonce-${nonce}'${dev ? " 'unsafe-eval'" : ''}`,
    // The board, the shelf and the covers place things with style attributes.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    // Stockfish and Maia, from /stockfish and /maia.
    "worker-src 'self'",
    FRAMES,
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ')
}
