import { describe, it, expect, vi } from 'vitest'
import type { OpeningDiagnosis } from '@chess-openings/domain'
import { cardDiagnosis } from '../card-diagnosis'

const diagnosis = (over: Partial<OpeningDiagnosis> = {}) =>
  ({ platform: 'lichess', username: 'EricRosen', gamesAnalyzed: 180, partial: false, openings: [], weaknesses: [], strengths: [], ...over }) as unknown as OpeningDiagnosis

describe('cardDiagnosis', () => {
  it('uses the diagnosis in memory and never computes one', async () => {
    const compute = vi.fn()
    const result = await cardDiagnosis({ cached: async () => diagnosis(), compute })

    expect(result.source).toBe('cached')
    expect(result.diagnosis?.gamesAnalyzed).toBe(180)
    expect(compute).not.toHaveBeenCalled()
  })

  it('golden: nothing in memory (the API restarted), so it computes the diagnosis', async () => {
    const result = await cardDiagnosis({ cached: async () => null, compute: async () => diagnosis() })

    expect(result.source).toBe('computed')
    expect(result.diagnosis?.username).toBe('EricRosen')
  })

  it('falls back to the generic card when the platform fails or the budget is spent', async () => {
    const failed = await cardDiagnosis({ cached: async () => null, compute: async () => { throw new Error('API error 429') } })
    const missing = await cardDiagnosis({ cached: async () => null, compute: async () => null })

    expect(failed).toMatchObject({ source: 'generic', diagnosis: null })
    expect(missing).toMatchObject({ source: 'generic', diagnosis: null })
  })

  it('a diagnosis without games is generic, and one in memory without games is not recomputed', async () => {
    const compute = vi.fn(async () => diagnosis())
    expect(await cardDiagnosis({ cached: async () => diagnosis({ gamesAnalyzed: 0 }), compute })).toMatchObject({ source: 'generic' })
    expect(compute).not.toHaveBeenCalled()

    expect(await cardDiagnosis({ cached: async () => null, compute: async () => diagnosis({ gamesAnalyzed: 0 }) })).toMatchObject({ source: 'generic' })
  })

  it('a partial diagnosis (the platform hit its deadline) still makes a full card', async () => {
    const result = await cardDiagnosis({ cached: async () => null, compute: async () => diagnosis({ gamesAnalyzed: 120, partial: true }) })

    expect(result).toMatchObject({ source: 'computed', diagnosis: { gamesAnalyzed: 120 } })
  })

  it('lets shared caches keep a full card for a day, a partial one briefly and the generic one for minutes', async () => {
    const full = await cardDiagnosis({ cached: async () => diagnosis(), compute: vi.fn() })
    const partial = await cardDiagnosis({ cached: async () => diagnosis({ partial: true }), compute: vi.fn() })
    const generic = await cardDiagnosis({ cached: async () => null, compute: async () => null })

    expect(full.cacheControl).toBe('public, max-age=3600, s-maxage=86400')
    expect(partial.cacheControl).toBe('public, max-age=600, s-maxage=600')
    expect(generic.cacheControl).toBe('public, max-age=60, s-maxage=300')
  })
})
