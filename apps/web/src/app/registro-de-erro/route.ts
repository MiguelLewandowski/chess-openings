import { routeOf } from '@/lib/app-routes'
import { clientIpFrom } from '@/lib/client-ip'
import { sendFailure } from '@/lib/report-error'

const MAX_BODY = 8_192

// Only our own pages. Every browser sends Origin on a POST; behind the hosting's proxy the host the
// visitor typed comes in X-Forwarded-Host.
function isOurPage(headers: Headers): boolean {
  const origin = headers.get('origin')
  const host = headers.get('x-forwarded-host') ?? headers.get('host')
  return origin !== null && URL.canParse(origin) && new URL(origin).host === host
}

// Where the browser tells what broke in it (lib/browser-errors.ts). The answer is the same whether
// it was kept or not.
export async function POST(request: Request) {
  const answer = new Response(null, { status: 204 })
  const length = Number(request.headers.get('content-length'))
  if (!isOurPage(request.headers) || !length || length > MAX_BODY) return answer

  const report: unknown = await request.json().catch(() => null)
  if (typeof report !== 'object' || report === null) return answer
  const text = (name: string) => {
    const value = (report as Record<string, unknown>)[name]
    return typeof value === 'string' ? value : ''
  }
  await sendFailure(
    {
      origin: 'browser',
      place: routeOf(text('pathname')),
      kind: text('kind') || 'Error',
      message: text('message'),
      stack: text('stack'),
      userAgent: request.headers.get('user-agent'),
    },
    clientIpFrom(request.headers),
  )
  return answer
}
