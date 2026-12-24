import { describe, it, expect } from 'vitest'
import { REST_DAYS_PER_WEEK, advanceStreak, currentStreak, restDaysLeft, type StreakState } from '../Streak'

// December 2026: the 14th is a Monday.
const at = (day: number) => new Date(Date.UTC(2026, 11, day, 15))
const iso = (day: number) => new Date(Date.UTC(2026, 11, day)).toISOString().slice(0, 10)
const state = (overrides: Partial<StreakState> = {}): StreakState => ({ lastStudyDate: null, streak: 0, best: 0, restDays: [], ...overrides })

// Studies on the given days (days since 1 December) and gives the state after each.
function study(days: number[], from: StreakState = state()): StreakState & { broke: number } {
  let current = from
  let broke = 0
  for (const day of days) {
    const next = advanceStreak(current, at(day))
    if (current.lastStudyDate && next.streak === 1) broke += 1
    current = { lastStudyDate: at(day), streak: next.streak, best: next.best, restDays: next.restDays }
  }
  return { ...current, broke }
}

describe('advanceStreak', () => {
  it('should start at 1 on the first study day', () => {
    expect(advanceStreak(state(), at(15))).toEqual({ streak: 1, best: 1, restDays: [], newRestDays: [] })
  })

  it('should not count a second session on the same day', () => {
    expect(advanceStreak(state({ lastStudyDate: at(15), streak: 4, best: 9 }), at(15))).toMatchObject({ streak: 4, best: 9 })
  })

  it('should grow by one after studying yesterday', () => {
    expect(advanceStreak(state({ lastStudyDate: at(14), streak: 4 }), at(15)).streak).toBe(5)
  })

  it('should keep the run over two days off in the same week, without counting them', () => {
    expect(advanceStreak(state({ lastStudyDate: at(14), streak: 4 }), at(17))).toEqual({ streak: 5, best: 5, restDays: [iso(15), iso(16)], newRestDays: [iso(15), iso(16)] })
  })

  it('should start over on the third day off of the same week', () => {
    expect(study([14, 16, 18, 20]).broke).toBe(1)
    expect(advanceStreak(state({ lastStudyDate: at(14), streak: 9, best: 9 }), at(18))).toEqual({ streak: 1, best: 9, restDays: [], newRestDays: [] })
  })

  it('should not weigh the days off of a broken run on the new one', () => {
    // Off Tuesday to Thursday (broken), back on Friday, off on Saturday, back on Sunday.
    expect(study([14, 18, 20])).toMatchObject({ streak: 2, broke: 1 })
  })

  it('should give two new days off every Monday', () => {
    expect(study([14, 17, 18, 19, 20, 21, 24])).toMatchObject({ broke: 0, streak: 7 })
  })

  // The rule by the letter: Saturday and Sunday close one week, Monday and Tuesday open the other.
  it('should accept four days in a row away, from Saturday to Tuesday', () => {
    expect(study([14, 15, 16, 17, 18, 23])).toMatchObject({ broke: 0, streak: 6 })
    expect(study([14, 15, 16, 17, 18, 24])).toMatchObject({ broke: 1, streak: 1 })
  })

  it('should never break in 90 days for who rests one fixed day a week or the whole weekend', () => {
    const days = Array.from({ length: 90 }, (_, i) => i + 14)
    const weekday = (day: number) => at(day).getUTCDay()
    expect(study(days.filter((d) => weekday(d) !== 3)).broke).toBe(0)
    expect(study(days.filter((d) => weekday(d) !== 0 && weekday(d) !== 6)).broke).toBe(0)
  })

  it('should keep the best run when a new one starts', () => {
    expect(study([14, 15, 16, 28])).toMatchObject({ streak: 1, best: 3 })
  })

  // Written under the old rule, a week could hold more days off than today's allows.
  it('should not judge a past week again', () => {
    const old = state({ lastStudyDate: at(21), streak: 20, restDays: [iso(8), iso(9), iso(10)] })
    expect(advanceStreak(old, at(22)).streak).toBe(21)
    expect(advanceStreak(old, at(23)).streak).toBe(21)
  })
})

describe('currentStreak', () => {
  const stored = (lastStudyDate: Date | null, frozenDays: string[] = []) => ({ lastStudyDate, streak: 4, bestStreak: 9, frozenDays })

  it('should be 0 when the user never studied', () => {
    expect(currentStreak(stored(null), at(15))).toBe(0)
  })

  it('should keep the stored run while the user still has today to study', () => {
    expect(currentStreak(stored(at(17)), at(17))).toBe(4)
    expect(currentStreak(stored(at(16)), at(17))).toBe(4)
  })

  it('should show the run while the days missed fit the days off of the week', () => {
    expect(currentStreak(stored(at(14)), at(17))).toBe(4)
    expect(currentStreak(stored(at(14)), at(18))).toBe(0)
    expect(currentStreak(stored(at(16), [iso(15), iso(14)]), at(18))).toBe(0)
  })
})

describe('restDaysLeft', () => {
  const stored = (lastStudyDate: Date | null, frozenDays: string[] = []) => ({ lastStudyDate, streak: 4, bestStreak: 4, frozenDays })

  it('should count down inside the week and come back on Monday', () => {
    expect(restDaysLeft(stored(null), at(15))).toBe(REST_DAYS_PER_WEEK)
    expect(restDaysLeft(stored(at(16), [iso(15)]), at(17))).toBe(1)
    expect(restDaysLeft(stored(at(16), [iso(15)]), at(19))).toBe(0)
    expect(restDaysLeft(stored(at(20), [iso(15), iso(16)]), at(21))).toBe(2)
  })
})
