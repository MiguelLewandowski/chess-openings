import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendTwice } from '../server-action'

describe('sendTwice', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('sends again after a quick refusal', async () => {
    const send = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('too fast')).mockResolvedValueOnce('ok')
    const answer = sendTwice(send)
    await vi.advanceTimersByTimeAsync(1000)
    expect(await answer).toBe('ok')
  })

  it('does not wait a second deadline on a silent API', async () => {
    const send = vi.fn(() => new Promise((_, reject) => setTimeout(() => reject(new Error('late')), 15_000)))
    const answer = expect(sendTwice(send)).rejects.toThrow('late')
    await vi.advanceTimersByTimeAsync(20_000)
    await answer
    expect(send).toHaveBeenCalledTimes(1)
  })
})
