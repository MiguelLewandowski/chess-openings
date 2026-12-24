import { NextResponse, type NextRequest } from 'next/server'
import { routeRequest } from '@/i18n/negotiate'
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, LOCALE_HEADER } from '@/i18n/locales'
import { PATHNAME_HEADER } from '@/lib/request-path'
import { publicCoursePath } from '@/lib/public-course-path'
import { SESSION_COOKIE } from '@/lib/session'
import { renewedSessionCookie } from '@/lib/session-renewal'
import { REPORT_ONLY_HEADER, reportOnlyPolicy } from '@/lib/security-headers'

// Picks the language of every page. /en/... and /es/... are served from the same routes
// (rewrite, the address keeps the prefix); /pt/... redirects to the address without prefix;
// without prefix the saved choice wins, else Portuguese (never the browser language).
export async function proxy(request: NextRequest) {
  const decision = routeRequest({
    pathname: request.nextUrl.pathname,
    cookie: request.cookies.get(LOCALE_COOKIE)?.value,
  })

  const renewal = renewedSessionCookie(request)

  const url = request.nextUrl.clone()
  const openCourse = decision.kind === 'redirect' ? null : publicCoursePath(decision.pathname, request.cookies.has(SESSION_COOKIE))
  url.pathname = openCourse ?? decision.pathname

  let response: NextResponse
  if (decision.kind === 'redirect') {
    response = NextResponse.redirect(url)
  } else {
    const headers = new Headers(request.headers)
    headers.set(LOCALE_HEADER, decision.locale)
    headers.set(PATHNAME_HEADER, decision.pathname)
    const policy = reportOnlyPolicy(btoa(crypto.randomUUID()), { dev: process.env.NODE_ENV === 'development' })
    headers.set(REPORT_ONLY_HEADER, policy)
    response =
      decision.kind === 'rewrite' || openCourse
        ? NextResponse.rewrite(url, { request: { headers } })
        : NextResponse.next({ request: { headers } })
    response.headers.set(REPORT_ONLY_HEADER, policy)
  }

  if (decision.setCookie) {
    response.cookies.set(LOCALE_COOKIE, decision.locale, { path: '/', maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: 'lax' })
  }
  const session = await renewal
  if (session) response.cookies.set(session)
  return response
}

export const config = {
  // Pages only: not the build output, the Stockfish files, icons or anything with an extension.
  matcher: ['/((?!_next/|stockfish/|.*\\.[^/]+$).*)'],
}
