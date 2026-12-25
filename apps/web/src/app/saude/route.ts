import { apiBase } from '@/lib/api-base'

// For the watcher outside (.github/workflows/vigia.yml): the site is well when it answers, reaches
// the API, and the API reaches the database. The reason of a failure is for the owner, not for here.
export const dynamic = 'force-dynamic'

const TIMEOUT_MS = 8_000

async function isWell(): Promise<boolean> {
  try {
    return (await fetch(`${apiBase()}/health`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })).ok
  } catch {
    return false
  }
}

export async function GET(): Promise<Response> {
  const well = await isWell()
  return new Response(well ? 'no ar' : 'fora do ar', {
    status: well ? 200 : 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}
