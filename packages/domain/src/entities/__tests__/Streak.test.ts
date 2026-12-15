import { describe, it, expect } from 'vitest'
import { MAX_STREAK_FREEZES, STREAK_FREEZE_EVERY_DAYS, advanceStreak } from '../Streak'

const now = new Date(2026, 11, 15, 20, 0)
const day = (offset: number) => new Date(2026, 11, 15 + offset, 9, 0)

describe('advanceStreak', () => {
  it('should start at 1 on the first study day', () => {
    expect(advanceStreak({ lastStudyDate: null, streak: 0, freezes: 0 }, now)).toEqual({
      streak: 1,
      freezes: 0,
      usedFreezes: 0,
      frozenDays: [],
      earnedFreeze: false,
    })
  })

  it('should not count a second session on the same day', () => {
    expect(advanceStreak({ lastStudyDate: day(0), streak: 4, freezes: 1 }, now).streak).toBe(4)
  })

  it('should grow by one after studying yesterday', () => {
    expect(advanceStreak({ lastStudyDate: day(-1), streak: 4, freezes: 0 }, now).streak).toBe(5)
  })

  it('should spend a freeze to cover one missed day instead of breaking the streak', () => {
    expect(advanceStreak({ lastStudyDate: day(-2), streak: 4, freezes: 1 }, now)).toEqual({
      streak: 5,
      freezes: 0,
      usedFreezes: 1,
      frozenDays: ['2026-12-14'],
      earnedFreeze: false,
    })
  })

  it('should cover two missed days with two freezes', () => {
    const next = advanceStreak({ lastStudyDate: day(-3), streak: 4, freezes: 2 }, now)
    expect(next).toMatchObject({ streak: 5, freezes: 0, usedFreezes: 2 })
  })

  it('should restart at 1 and keep the freezes when the gap is longer than they cover', () => {
    expect(advanceStreak({ lastStudyDate: day(-4), streak: 9, freezes: 2 }, now)).toEqual({
      streak: 1,
      freezes: 2,
      usedFreezes: 0,
      frozenDays: [],
      earnedFreeze: false,
    })
  })

  it('should earn a freeze each time the streak reaches a full week', () => {
    const next = advanceStreak({ lastStudyDate: day(-1), streak: STREAK_FREEZE_EVERY_DAYS - 1, freezes: 0 }, now)
    expect(next).toMatchObject({ streak: STREAK_FREEZE_EVERY_DAYS, freezes: 1, earnedFreeze: true })
  })

  it('should not hold more than the maximum number of freezes', () => {
    const next = advanceStreak(
      { lastStudyDate: day(-1), streak: STREAK_FREEZE_EVERY_DAYS * 2 - 1, freezes: MAX_STREAK_FREEZES },
      now,
    )
    expect(next).toMatchObject({ freezes: MAX_STREAK_FREEZES, earnedFreeze: false })
  })

  it('should not earn a freeze again on the same day', () => {
    const next = advanceStreak({ lastStudyDate: day(0), streak: STREAK_FREEZE_EVERY_DAYS, freezes: 1 }, now)
    expect(next).toMatchObject({ freezes: 1, earnedFreeze: false })
  })
})
