import { describe, it, expect } from 'vitest'
import { studyDayStart } from '../StudyDay'
import { applySM2, daysAway, schedulePractice, type SM2Result } from '../UserProgress'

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

describe('daysAway', () => {
  const now = new Date('2026-12-14T15:00:00-03:00')
  const away = (interval: number, days: number, leftBookAt: Date | null = null) => daysAway({ interval, practicedAt: studyDayStart(now, -days), leftBookAt }, now)

  it('should be the interval that was set, whatever the student trained in between or however late', () => {
    expect([away(6, 6), away(16, 5), away(6, 40)]).toEqual([6, 16, 6])
  })

  it('should be the real days when a game brought the line back, from one day up to the interval', () => {
    expect([away(30, 10, now), away(30, 0, now), away(6, 40, now)]).toEqual([10, 1, 6])
  })
})

describe('schedulePractice', () => {
  // 15h in Brasília; reviews are due from the first minute of their day.
  const now = new Date('2026-12-14T15:00:00-03:00')
  const daysFromNow = (days: number) => studyDayStart(now, days)
  // First run of the day with one slip: SM-2 brought the line back tomorrow.
  const learnedToday: SM2Result = { easinessFactor: 2.36, interval: 1, repetitions: 1, nextReview: daysFromNow(1) }

  it('should run plain SM-2 on the first practice of an item', () => {
    const { sm2Result, early } = schedulePractice(null, 4, now)

    expect(early).toBe(false)
    expect(sm2Result).toMatchObject({ repetitions: 1, interval: 1 })
    expect(sm2Result.nextReview).toEqual(new Date('2026-12-15T00:00:00-03:00'))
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

  it('should grow the next interval from the days a line brought back was really away', () => {
    const broughtBack = { easinessFactor: 2.5, interval: 30, repetitions: 4, nextReview: daysFromNow(0), practicedAt: daysFromNow(-10), leftBookAt: daysFromNow(-1) }

    expect(schedulePractice(broughtBack, 5, now).sm2Result).toMatchObject({ interval: 25, repetitions: 5 })
  })

  it('should schedule a late review as if it had come on its day', () => {
    const onTime = { easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview: daysFromNow(0), practicedAt: daysFromNow(-6), leftBookAt: null }
    const late = { ...onTime, nextReview: daysFromNow(-20), practicedAt: daysFromNow(-26) }

    expect(schedulePractice(late, 5, now)).toEqual(schedulePractice(onTime, 5, now))
    expect(schedulePractice(late, 5, now).sm2Result.interval).toBe(15)
  })

  it('should keep the dates of the line out of the schedule', () => {
    const early = { ...learnedToday, practicedAt: now, leftBookAt: null }

    expect(schedulePractice(early, 5, now).sm2Result).toEqual(learnedToday)
  })

  // The practice clears the mark of the game: the old interval must not come back with it.
  it('should write down the real days when a line brought back is redone before its day', () => {
    const broughtBack = { easinessFactor: 2.5, interval: 30, repetitions: 4, nextReview: daysFromNow(1), practicedAt: daysFromNow(-3), leftBookAt: now }

    const { sm2Result, early } = schedulePractice(broughtBack, 5, now)

    expect(early).toBe(true)
    expect(sm2Result).toEqual({ easinessFactor: 2.5, interval: 3, repetitions: 4, nextReview: daysFromNow(1) })
  })

  it('should advance the interval on the day the review is due', () => {
    const dueToday: SM2Result = { easinessFactor: 2.5, interval: 1, repetitions: 1, nextReview: daysFromNow(0) }

    const { sm2Result, early } = schedulePractice(dueToday, 5, now)

    expect(early).toBe(false)
    expect(sm2Result).toMatchObject({ repetitions: 2, interval: 6 })
  })

  it('should advance a review that is overdue', () => {
    const overdue: SM2Result = { easinessFactor: 2.5, interval: 6, repetitions: 2, nextReview: daysFromNow(-3) }

    expect(schedulePractice(overdue, 5, now).sm2Result).toMatchObject({ repetitions: 3, interval: 15 })
  })
})
