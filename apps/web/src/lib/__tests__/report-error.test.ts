import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/registro-de-erro/route'
import { onRequestError } from '@/instrumentation'
import { reportError } from '../report-error'

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-real-ip': '203.0.113.7', 'user-agent': 'Safari' }) }))

let api: ReturnType<typeof vi.fn>
const sent = () => api.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string) as Record<string, unknown>)

beforeEach(() => {
  api = vi.fn(async () => new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', api)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('reportError', () => {
  it('writes the log and tells the API, with the address of the visitor for its limit', async () => {
    reportError('register', new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } }))
    expect(console.error).toHaveBeenCalled()
    await vi.waitFor(() => expect(api).toHaveBeenCalled())
    expect(sent()).toMatchObject([{ origin: 'action', place: 'register', kind: 'TypeError', message: 'fetch failed (ECONNRESET)' }])
    expect((api.mock.calls[0][1] as { headers: Record<string, string> }).headers['x-client-ip']).toBe('203.0.113.7')
  })

  it('never fails, nor tells about itself, when the API is out', async () => {
    api.mockRejectedValue(new TypeError('fetch failed'))
    reportError('register', new Error('boom'))
    await vi.waitFor(() => expect(api).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(api).toHaveBeenCalledTimes(1)
    expect(console.error).toHaveBeenCalledTimes(1)
  })

  it('leaves out a refusal and what the API already kept', async () => {
    for (const status of [401, 429, 500, 503]) reportError('register', new Error(`API error ${status}: {}`))
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(api).not.toHaveBeenCalled()
  })
})

describe('onRequestError', () => {
  const fail = (error: unknown, routeType: 'render' | 'action') =>
    onRequestError(
      error,
      { path: '/lessons/cmj3x8q0f0001l508abcd1234?token=segredo', method: 'GET', headers: { cookie: 'session=abc', 'x-forwarded-for': '1.1.1.1, 203.0.113.9' } },
      { routerKind: 'App Router', routePath: '/(app)/lessons/[lessonId]', routeType, revalidateReason: undefined },
    )

  it('tells the route as the code names it, and nothing of the request', async () => {
    await fail(new TypeError('x'), 'render')
    await fail(new TypeError('x'), 'action')
    expect(sent()).toMatchObject([
      { origin: 'web', place: '/lessons/[lessonId]', kind: 'TypeError' },
      { origin: 'action', place: '/lessons/[lessonId]' },
    ])
    expect(JSON.stringify(sent())).not.toMatch(/cmj3|segredo|session/)
  })

  it('leaves out the signals of Next', async () => {
    await fail(Object.assign(new Error('x'), { digest: 'NEXT_REDIRECT;replace;/login;307;' }), 'render')
    expect(api).not.toHaveBeenCalled()
  })
})

describe('what the browser tells', () => {
  const stack = 'TypeError: x\n    at f (https://site.example/_next/static/chunks/a.js:1:2)'
  const post = (body: string, headers: Record<string, string> = {}) =>
    POST(
      new Request('http://internal:3000/registro-de-erro', {
        method: 'POST',
        body,
        headers: { origin: 'https://site.example', 'x-forwarded-host': 'site.example', 'content-length': String(body.length), 'user-agent': 'Safari', ...headers },
      }),
    )
  const report = JSON.stringify({ pathname: '/en/lessons/abc', kind: 'TypeError', message: 'x', stack })

  it('goes on with the route instead of the address', async () => {
    expect((await post(report)).status).toBe(204)
    expect(sent()).toMatchObject([{ origin: 'browser', place: '/lessons/[lessonId]', kind: 'TypeError', message: 'x' }])
  })

  it('is refused in silence from another site, too long or without sense', async () => {
    await post(report, { origin: 'https://other.example' })
    await post(report, { origin: 'null' })
    await post(report, { 'content-length': '9000' })
    await post('no json')
    await post('null')
    expect(api).not.toHaveBeenCalled()
  })
})
