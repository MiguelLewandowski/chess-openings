import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

import { apiClient } from '../api-client'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// An API that accepts the call and never answers, with the deadline already over. Returns the
// deadlines asked for.
function silentApi() {
  const deadline = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => AbortSignal.abort(new DOMException('late', 'TimeoutError')))
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => (init.signal?.aborted ? Promise.reject(init.signal.reason) : new Promise(() => {})))
  return deadline
}

describe('apiClient reads', () => {
  it('gives up after 10 s, so the page shows its error instead of hanging with the API', async () => {
    const deadline = silentApi()
    await expect(apiClient.progress.today('t')).rejects.toThrow('late')
    await expect(apiClient.lessons.open('l1', 't')).rejects.toThrow('late')
    expect(deadline.mock.calls).toEqual([[10_000], [10_000]])
  })

  it("leaves the reading of the student's games its own, longer time", async () => {
    const deadline = silentApi()
    await expect(apiClient.mistakes.games('lichess', 'someone', 't')).rejects.toThrow('late')
    expect(deadline.mock.calls).toEqual([[120_000]])
  })

  it('does not cut a write: what it recorded would be unknown', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{}'))
    vi.stubGlobal('fetch', fetchMock)
    await apiClient.progress.finishPomodoro('2026-12-14T12:00:00Z', '2026-12-14T12:25:00Z', 't')
    expect(fetchMock.mock.calls[0][1]?.signal).toBeUndefined()
  })

  it('tells a locked course from any other refusal', async () => {
    const answer = (status: number, body: object) => vi.stubGlobal('fetch', async () => Response.json(body, { status }))
    answer(403, { code: 'COURSE_LOCKED', course: { slug: 'caro-kann', name: 'Caro-Kann', language: 'pt' } })
    expect(await apiClient.lessons.open('l1', 't')).toMatchObject({ status: 'locked', course: { slug: 'caro-kann' } })
    answer(404, {})
    expect(await apiClient.lessons.open('l1', 't')).toBeNull()
    answer(503, { code: 'DATABASE_UNAVAILABLE' })
    await expect(apiClient.lessons.open('l1', 't')).rejects.toThrow('API error 503')
  })
})
