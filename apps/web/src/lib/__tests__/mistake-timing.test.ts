import { describe, it, expect, vi, afterEach } from 'vitest'
import { PUZZLE_MIN_SOLVE_MS } from '@chess-openings/domain'
import { answerDelayMs, retryAfterSeconds } from '../mistake-timing'
import { EngineTimeoutError, withTimeouts, type MistakeEngine } from '../mistake-analysis'

afterEach(() => vi.useRealTimers())

describe('answerDelayMs', () => {
  it('should hold a fast answer until the minimum time since the card showed up', () => {
    expect(answerDelayMs(10_000, 10_500)).toBeGreaterThanOrEqual(PUZZLE_MIN_SOLVE_MS - 500)
  })

  it('should send at once when the student already took long enough', () => {
    expect(answerDelayMs(10_000, 10_000 + PUZZLE_MIN_SOLVE_MS + 1_000)).toBe(0)
  })
})

describe('retryAfterSeconds', () => {
  it('should read when to come back from the API error', () => {
    const error = new Error('API error 503: {"statusCode":503,"code":"SOURCE_UNAVAILABLE","retryAfterSeconds":45}')
    expect(retryAfterSeconds(error)).toBe(45)
  })

  it('should give null without a number', () => {
    expect(retryAfterSeconds(new Error('API error 503: oops'))).toBeNull()
    expect(retryAfterSeconds('x')).toBeNull()
  })
})

describe('withTimeouts', () => {
  it('should give up on a search that never answers and stop the engine', async () => {
    vi.useFakeTimers()
    const cancel = vi.fn()
    const stuck: MistakeEngine & { cancel: () => void } = {
      analyze: () => new Promise(() => undefined),
      candidates: () => new Promise(() => undefined),
      cancel,
    }
    const engine = withTimeouts(stuck, { firstMs: 1000, eachMs: 500 })
    const search = engine.analyze('fen', { depth: 10 })
    const failed = expect(search).rejects.toBeInstanceOf(EngineTimeoutError)
    await vi.advanceTimersByTimeAsync(1000)
    await failed
    expect(cancel).toHaveBeenCalled()
  })

  it('should pass a quick answer through', async () => {
    const quick: MistakeEngine & { cancel: () => void } = {
      analyze: async () => ({ kind: 'cp', cp: 10 }),
      candidates: async () => [],
      cancel: () => undefined,
    }
    await expect(withTimeouts(quick, { firstMs: 1000, eachMs: 500 }).analyze('fen', { depth: 10 })).resolves.toEqual({ kind: 'cp', cp: 10 })
  })
})
