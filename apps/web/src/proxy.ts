import { NextResponse, type NextRequest } from 'next/server'
import { PATHNAME_HEADER } from '@/lib/request-path'

export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers)
  headers.set(PATHNAME_HEADER, request.nextUrl.pathname)
  return NextResponse.next({ request: { headers } })
}

export const config = {
  // Pages only: not the build's assets, images or files with an extension.
  matcher: ['/((?!_next/static|_next/image|.*\\..*).*)'],
}
