import { describe, it, expect } from 'vitest'
import {
  DAILY_GOAL_OPTIONS,
  DEFAULT_DAILY_GOAL,
  addDailyXp,
  dailyGoalProgress,
  effectiveDailyGoal,
  isDailyGoalOption,
  xpEarnedToday,
} from '../DailyGoal'

// Brasília wall-clock times: the study day follows America/Sao_Paulo whatever the machine's TZ.
const now = new Date('2026-12-15T20:00:00-03:00')

describe('isDailyGoalOption', () => {
  it('should accept only the offered goals', () => {
    for (const goal of DAILY_GOAL_OPTIONS) expect(isDailyGoalOption(goal)).toBe(true)
    expect(isDailyGoalOption(15)).toBe(false)
    expect(isDailyGoalOption(0)).toBe(false)
  })
})

describe('effectiveDailyGoal', () => {
  it('should fall back to the default goal when the student never chose one', () => {
    expect(effectiveDailyGoal(null)).toBe(DEFAULT_DAILY_GOAL)
    expect(effectiveDailyGoal(50)).toBe(50)
  })

  it('should treat a stored value outside the options as not chosen', () => {
    expect(effectiveDailyGoal(7)).toBe(DEFAULT_DAILY_GOAL)
  })
})

describe('xpEarnedToday', () => {
  it('should be 0 when nothing was earned yet', () => {
    expect(xpEarnedToday({ dailyXp: 0, dailyXpDate: null }, now)).toBe(0)
  })

  it('should keep the XP earned earlier the same day', () => {
    expect(xpEarnedToday({ dailyXp: 12, dailyXpDate: new Date('2026-12-15T00:05:00-03:00') }, now)).toBe(12)
  })

  it('should start from 0 on a new day', () => {
    expect(xpEarnedToday({ dailyXp: 40, dailyXpDate: new Date('2026-12-14T23:59:00-03:00') }, now)).toBe(0)
  })
})

describe('addDailyXp', () => {
  it('should add to the same day', () => {
    expect(addDailyXp({ dailyXp: 12, dailyXpDate: new Date('2026-12-15T08:00:00-03:00') }, 6, now)).toEqual({ dailyXp: 18, dailyXpDate: now })
  })

  it('should restart the count on a new day', () => {
    expect(addDailyXp({ dailyXp: 40, dailyXpDate: new Date('2026-12-14T08:00:00-03:00') }, 6, now)).toEqual({ dailyXp: 6, dailyXpDate: now })
  })
})

describe('dailyGoalProgress', () => {
  it('should report the share of the goal, capped at 1', () => {
    expect(dailyGoalProgress(5, 20)).toEqual({ xp: 5, goal: 20, ratio: 0.25, reached: false })
    expect(dailyGoalProgress(35, 20)).toEqual({ xp: 35, goal: 20, ratio: 1, reached: true })
  })

  it('should say the goal was reached by this run only when it crossed the line now', () => {
    expect(dailyGoalProgress(22, 20, 15).reachedNow).toBe(true)
    expect(dailyGoalProgress(30, 20, 22).reachedNow).toBe(false)
    expect(dailyGoalProgress(18, 20, 10).reachedNow).toBe(false)
  })
})
