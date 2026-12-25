import { isNoise, type RawFailure } from '@chess-openings/domain'
import { headers as requestHeaders } from 'next/headers'
import { apiBase } from './api-base'
import { CLIENT_IP_HEADER, CLIENT_IP_SECRET_HEADER, clientIpFrom, clientIpSecret } from './client-ip'

const TIMEOUT_MS = 3_000

type Failure = Omit<RawFailure, 'version'>

// Next's own signals (redirect, not found) travel as errors with one of these.
const isSignal = (error: unknown) => String((error as { digest?: unknown } | null)?.digest ?? '').startsWith('NEXT_')

// What an error says of itself. "fetch failed" alone does not tell why: the code is in its cause.
export function describeError(error: unknown): Pick<Failure, 'kind' | 'message' | 'stack'> {
  if (!(error instanceof Error)) return { kind: typeof error, message: String(error) }
  const code = (error.cause as { code?: unknown } | undefined)?.code
  return { kind: error.name, message: typeof code === 'string' ? `${error.message} (${code})` : error.message, stack: error.stack }
}

// Puts a failure in the owner's list (/admin/erros), through the API. One try and no complaint: a
// report that fails must not become another error.
export async function sendFailure(failure: Failure, ip: string | null): Promise<void> {
  if (isNoise(failure)) return
  const cut = (text: string | null | undefined, max: number) => text?.slice(0, max)
  try {
    await fetch(`${apiBase()}/errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [CLIENT_IP_SECRET_HEADER]: clientIpSecret(), ...(ip ? { [CLIENT_IP_HEADER]: ip } : {}) },
      body: JSON.stringify({
        origin: failure.origin,
        place: cut(failure.place, 200),
        kind: cut(failure.kind, 200),
        message: cut(failure.message, 4_000),
        stack: cut(failure.stack, 8_000),
        userAgent: cut(failure.userAgent, 512),
        version: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7),
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    // The API is out, or slow: the server's log has the error.
  }
}

// Null outside a request.
async function visitorHeaders() {
  try {
    return await requestHeaders()
  } catch {
    return null
  }
}

// For a server action or a route that catches the error and answers something kind: the person sees
// the message, the log keeps the error and the owner gets it in the list. Never waited for.
export function reportError(place: string, error: unknown): void {
  console.error(`${place}:`, error)
  if (isSignal(error)) return
  void (async () => {
    const headers = await visitorHeaders()
    const failure: Failure = { origin: 'action', place, ...describeError(error), userAgent: headers?.get('user-agent') }
    await sendFailure(failure, headers && clientIpFrom(headers))
  })()
}

// What nobody caught, told by Next (instrumentation.ts).
export async function reportUncaught(
  error: unknown,
  headers: Record<string, string | string[] | undefined>,
  { place, action }: { place: string; action: boolean },
): Promise<void> {
  if (isSignal(error)) return
  const header = (name: string) => {
    const value = headers[name]
    return (Array.isArray(value) ? value.at(-1) : value) ?? null
  }
  await sendFailure({ origin: action ? 'action' : 'web', place, ...describeError(error), userAgent: header('user-agent') }, clientIpFrom({ get: header }))
}
