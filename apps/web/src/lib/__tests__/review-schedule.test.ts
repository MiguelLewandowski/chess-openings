import { describe, expect, it } from 'vitest'
import { formatDayList, formatDays, reviewDays, reviewSchedule, reviewsToMaster } from '../review-schedule'

const PT = { one: '{count} dia', other: '{count} dias' }
const EN = { one: '{count} day', other: '{count} days' }
const ES = { one: '{count} día', other: '{count} días' }

describe('reviewSchedule', () => {
  it('should follow SM-2: 1 day, 6 days, then multiplied by the easiness', () => {
    expect(reviewSchedule(5, 5)).toEqual([1, 6, 16, 45, 131])
  })

  it('should space the reviews less when the score is lower', () => {
    expect(reviewSchedule(3, 4)).toEqual([1, 6, 13, 27])
  })

  it('should keep a failing line on a one-day loop', () => {
    expect(reviewSchedule(2, 3)).toEqual([1, 1, 1])
  })
})

describe('reviewsToMaster', () => {
  it('should count the reviews until the interval reaches three weeks', () => {
    expect(reviewsToMaster(5)).toBe(4)
    expect(reviewsToMaster(3)).toBe(4)
  })

  it('should be null for a score that never passes', () => {
    expect(reviewsToMaster(2)).toBeNull()
  })
})

describe('formatDays', () => {
  it('should use the singular for one day', () => {
    expect(formatDays(1, 'pt', PT)).toBe('1 dia')
    expect(formatDays(16, 'pt', PT)).toBe('16 dias')
    expect(formatDays(1, 'en', EN)).toBe('1 day')
    expect(formatDays(16, 'es', ES)).toBe('16 días')
  })
})

describe('formatDayList', () => {
  it('should join the intervals into one phrase', () => {
    expect(formatDayList([1, 6, 16, 45], 'pt', PT)).toBe('1, 6, 16 e 45 dias')
    expect(formatDayList([1], 'pt', PT)).toBe('1 dia')
  })

  it('should join them the way English and Spanish do', () => {
    expect(formatDayList([1, 6, 16, 45], 'en', EN)).toBe('1, 6, 16, and 45 days')
    expect(formatDayList([1, 6, 16, 45], 'es', ES)).toBe('1, 6, 16 y 45 días')
    expect(formatDayList([1], 'es', ES)).toBe('1 día')
  })
})

describe('reviewDays', () => {
  // The intervals count from the review before; the calendar days are their running sum.
  it('should turn the intervals 1, 6, 16 and 45 into the days 1, 7, 23 and 68', () => {
    expect(reviewDays(reviewSchedule(5, 4))).toEqual([1, 7, 23, 68])
  })

  it('should add up the intervals of a lower score the same way', () => {
    expect(reviewSchedule(4, 4)).toEqual([1, 6, 15, 38])
    expect(reviewDays([1, 6, 15, 38])).toEqual([1, 7, 22, 60])
  })

  it('should give no days for no intervals', () => {
    expect(reviewDays([])).toEqual([])
  })
})
