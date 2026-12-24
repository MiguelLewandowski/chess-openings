import { describe, it, expect } from 'vitest'
import type { FunnelStep } from '@chess-openings/domain'
import { barShare, biggestDrop, parsePeriod, retentionShare } from '../metrics-view'

const step = (key: FunnelStep['key'], count: number, rateFromPrevious: number | null): FunnelStep => ({ key, count, rateFromPrevious })

describe('parsePeriod', () => {
  it('accepts 7, 30 and 90 days and falls back to 30', () => {
    expect(parsePeriod('7')).toBe(7)
    expect(parsePeriod('90')).toBe(90)
    expect(parsePeriod('15')).toBe(30)
    expect(parsePeriod(undefined)).toBe(30)
    expect(parsePeriod(['7', '90'])).toBe(7)
  })
})

describe('biggestDrop', () => {
  it('points at the step that keeps the smallest share of the previous one', () => {
    const funnel = [step('visitors', 100, null), step('startedLesson', 40, 0.4), step('completedLesson', 10, 0.25), step('returnedDay1', 8, 0.8)]
    expect(biggestDrop(funnel)).toBe('completedLesson')
  })

  it('has none when no step has a rate', () => {
    expect(biggestDrop([step('visitors', 0, null), step('startedLesson', 0, null)])).toBeNull()
  })

  it('does not point at a step that lost nobody', () => {
    expect(biggestDrop([step('visitors', 3, null), step('startedLesson', 3, 1)])).toBeNull()
  })
})

describe('barShare', () => {
  it('sizes each bar against the largest step, 0 when everything is zero', () => {
    expect(barShare(50, [100, 50, 0])).toBe(0.5)
    expect(barShare(0, [0, 0])).toBe(0)
  })
})

describe('retentionShare', () => {
  it('is the share that came back, null for an empty cell', () => {
    expect(retentionShare({ returned: 1, eligible: 4 })).toBe(0.25)
    expect(retentionShare(null)).toBeNull()
  })
})
