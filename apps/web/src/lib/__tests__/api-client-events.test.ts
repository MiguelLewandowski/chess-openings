import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

import { apiClient } from '../api-client'

afterEach(() => vi.unstubAllGlobals())

describe('apiClient.events.record', () => {
  it('gives up after 2 s, so counting a visit never holds the other server actions', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn((_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
    )
    vi.stubGlobal('fetch', fetchMock)

    const pending = apiClient.events.record({ type: 'visit', userAgent: 'x' })
    const outcome = expect(pending).rejects.toBeDefined()
    await vi.advanceTimersByTimeAsync(2_000)
    await outcome
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
    vi.useRealTimers()
  })
})
