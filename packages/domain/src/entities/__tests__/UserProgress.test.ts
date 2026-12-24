import { describe, it, expect } from 'vitest'
import { applySM2, calcStreak, currentStreak, isEarlyPractice, schedulePractice, type SM2Result } from '../UserProgress'

describe('applySM2', () => {
  it('should reset interval and repetitions when quality < 3', () => {
    const result = applySM2({ easinessFactor: 2.5, interval: 10, repetitions: 3 }, 2)
    expect(result.repetitions).toBe(0)
    expect(result.interval).toBe(1)
  })

  it('should set interval to 1 on first correct answer', () => {
    const result = applySM2({ easinessFactor: 2.5, interval: 0, repetitions: 0 }, 5)
    expect(result.interval).toBe(1)
    expect(result.repetitions).toBe(1)
  })

  it('should set interval to 6 on second correct answer', () => {
    const result = applySM2({ easinessFactor: 2.5, interval: 1, repetitions: 1 }, 5)
    expect(result.interval).toBe(6)
    expect(result.repetitions).toBe(2)
  })

  it('should multiply interval by easiness factor from third answer onward', () => {
    const result = applySM2({ easinessFactor: 2.5, interval: 6, repetitions: 2 }, 5)
    expect(result.interval).toBe(15)
    expect(result.repetitions).toBe(3)
  })

  it('should not drop easiness factor below 1.3', () => {
    const result = applySM2({ easinessFactor: 1.3, interval: 1, repetitions: 0 }, 0)
    expect(result.easinessFactor).toBeGreaterThanOrEqual(1.3)
  })

  it('should return a future nextReview date', () => {
    const result = applySM2({ easinessFactor: 2.5, interval: 0, repetitions: 0 }, 5)
    expect(result.nextReview.getTime()).toBeGreaterThan(Date.now())
  })
})

describe('calcStreak', () => {
  it('should return 1 when there is no previous study date', () => {
    expect(calcStreak(null, 5)).toBe(1)
  })

  it('should keep current streak when already studied today', () => {
    expect(calcStreak(new Date(), 5)).toBe(5)
  })

  it('should increment streak when last study was yesterday', () => {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    expect(calcStreak(yesterday, 5)).toBe(6)
  })

  it('should reset streak to 1 when gap is greater than 1 day', () => {
    const twoDaysAgo = new Date()
    twoDaysAgo.setDate(twoDaysAgo.getDate() - 2)
    expect(calcStreak(twoDaysAgo, 5)).toBe(1)
  })
})

describe('currentStreak', () => {
  const now = new Date(2026, 8, 26, 9, 0)

  it('should return 0 when the user never studied', () => {
    expect(currentStreak(null, 0, 0, now)).toBe(0)
  })

  it('should keep the stored streak when the user studied today', () => {
    expect(currentStreak(new Date(2026, 8, 26, 8, 0), 4, 0, now)).toBe(4)
  })

  it('should keep the stored streak while the user still has today to study', () => {
    expect(currentStreak(new Date(2026, 8, 25, 23, 59), 4, 0, now)).toBe(4)
  })

  it('should return 0 once a whole day was missed', () => {
    expect(currentStreak(new Date(2026, 8, 24, 23, 59), 4, 0, now)).toBe(0)
  })

  it('should keep the streak while the missed days are covered by streak freezes', () => {
    expect(currentStreak(new Date(2026, 8, 24, 10, 0), 4, 1, now)).toBe(4)
    expect(currentStreak(new Date(2026, 8, 23, 10, 0), 4, 1, now)).toBe(0)
  })
})

describe('schedulePractice', () => {
  const now = new Date(2026, 11, 14, 15, 0)
  const daysFromNow = (days: number) => new Date(2026, 11, 14 + days, 10, 0)
  // First run of the day with one slip: SM-2 brought the line back tomorrow.
  const learnedToday: SM2Result = { easinessFactor: 2.36, interval: 1, repetitions: 1, nextReview: daysFromNow(1) }

  it('should run plain SM-2 on the first practice of an item', () => {
    const { sm2Result, early } = schedulePractice(null, 4, now)

    expect(early).toBe(false)
    expect(sm2Result).toMatchObject({ repetitions: 1, interval: 1 })
    expect(sm2Result.nextReview).toEqual(new Date(2026, 11, 15, 15, 0))
  })

  it('should not stretch the interval when the same lesson is redone on the same day', () => {
    const { sm2Result, early } = schedulePractice(learnedToday, 4, now)

    expect(early).toBe(true)
    expect(sm2Result).toEqual(learnedToday)
  })

  it('should keep a far review date when an early practice goes well', () => {
    const scheduled: SM2Result = { easinessFactor: 2.5, interval: 15, repetitions: 3, nextReview: daysFromNow(9) }

    expect(schedulePractice(scheduled, 5, now).sm2Result).toEqual(scheduled)
  })

  it('should bring the line back tomorrow when an early practice fails, never later', () => {
    const scheduled: SM2Result = { easinessFactor: 2.5, interval: 15, repetitions: 3, nextReview: daysFromNow(9) }

    const { sm2Result, early } = schedulePractice(scheduled, 2, now)

    expect(early).toBe(true)
    expect(sm2Result).toMatchObject({ repetitions: 0, interval: 1 })
    expect(sm2Result.nextReview.getTime()).toBeLessThan(scheduled.nextReview.getTime())
    expect(sm2Result.easinessFactor).toBeLessThan(scheduled.easinessFactor)
  })

  it('should advance the interval when the review is due, even before its hour', () => {
    const dueToday: SM2Result = { easinessFactor: 2.5, interval: 1, repetitions: 1, nextReview: new Date(2026, 11, 14, 20, 0) }

    const { sm2Result, early } = schedulePractice(dueToday, 5, now)

    expect(early).toBe(false)
    expect(sm2Result).toMatchObject({ repetitions: 2, interval: 6 })
  })

  it('should advance a review that is overdue', () => {
    const overdue: SM2Result = { easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview: daysFromNow(-3) }

    expect(schedulePractice(overdue, 5, now).sm2Result).toMatchObject({ repetitions: 3, interval: 15 })
  })
})

describe('isEarlyPractice', () => {
  const now = new Date(2026, 11, 14, 15, 0)

  it('should count only a review whose day has not come yet', () => {
    const at = (nextReview: Date): SM2Result => ({ easinessFactor: 2.5, interval: 1, repetitions: 1, nextReview })

    expect(isEarlyPractice(null, now)).toBe(false)
    expect(isEarlyPractice(at(new Date(2026, 11, 15, 0, 5)), now)).toBe(true)
    expect(isEarlyPractice(at(new Date(2026, 11, 14, 23, 0)), now)).toBe(false)
    expect(isEarlyPractice(at(new Date(2026, 11, 10)), now)).toBe(false)
  })
})
