import { describe, expect, it } from 'vitest'
import { reviewSchedule } from '../review-schedule'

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
