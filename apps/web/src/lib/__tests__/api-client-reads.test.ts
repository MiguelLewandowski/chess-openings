import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

import { apiClient } from '../api-client'
import { COMPLETION_TIMEOUT_MS } from '../pending-completion'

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

describe('apiClient deadlines', () => {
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

  it('gives a write 15 s, so its button comes back', async () => {
    const deadline = silentApi()
    await expect(apiClient.auth.login('a@b.c', 'secret')).rejects.toThrow('late')
    await expect(apiClient.access.redeem('ABC', 't')).rejects.toThrow('late')
    expect(deadline.mock.calls).toEqual([[15_000], [15_000]])
  })

  it('waits for the end of a lesson longer than its screen does: a late answer still counts', async () => {
    const deadline = silentApi()
    await expect(apiClient.progress.complete('e1', { mistakes: 0, pieceHints: 0, revealedMoves: 0 }, 't')).rejects.toThrow('late')
    expect(deadline.mock.calls[0][0]).toBeGreaterThan(COMPLETION_TIMEOUT_MS)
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
