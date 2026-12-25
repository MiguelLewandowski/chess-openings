import { unstable_rethrow } from 'next/navigation'
import { retryAfterSeconds } from '@/lib/mistake-timing'
import { apiErrorStatus } from '@/lib/sparring'

// Reading somebody's games can fail in ways the page explains differently: no such player, the
// platform (or our limit) asking to wait, or no answer at all.
export type PlatformCall<T> = { status: 'ok'; value: T } | { status: 'not-found' } | { status: 'busy'; retryAfter: number | null } | { status: 'error' }

export async function callPlatform<T>(run: () => Promise<T>): Promise<PlatformCall<T>> {
  try {
    return { status: 'ok', value: await run() }
  } catch (error) {
    unstable_rethrow(error)
    const status = apiErrorStatus(error)
    if (status === 404) return { status: 'not-found' }
    if (status === 429 || status === 503) return { status: 'busy', retryAfter: retryAfterSeconds(error) }
    return { status: 'error' }
  }
}
