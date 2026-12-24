import { describe, it, expect } from 'vitest'
import { studyDaysBetween, studyDaysMissed } from '../StudyDay'
import { advanceStreak, currentStreak } from '../Streak'
import { xpEarnedToday } from '../DailyGoal'

// Monday 14/12/2026 22:00 in Brasília is already Tuesday 01:00 UTC; Tuesday 20:00 is 23:00 UTC.
const monday22h = new Date('2026-12-15T01:00:00Z')
const tuesday20h = new Date('2026-12-15T23:00:00Z')
// 21:00 in Brasília is midnight UTC: the UTC date turns, the Brasília day does not.
const monday2059 = new Date('2026-12-14T23:59:00Z')
const monday2101 = new Date('2026-12-15T00:01:00Z')

describe('studyDaysBetween (Brasília calendar)', () => {
  it('counts 22h on Monday and 20h on Tuesday as different days, though both are Tuesday in UTC', () => {
    expect(studyDaysBetween(monday22h, tuesday20h)).toBe(1)
  })

  it('does not turn the day at 21h, when only the UTC date changes', () => {
    expect(studyDaysBetween(monday2059, monday2101)).toBe(0)
  })

  it('lists the Brasília days skipped between two study days', () => {
    expect(studyDaysMissed(new Date('2026-12-12T15:00:00Z'), tuesday20h)).toEqual(['2026-12-13', '2026-12-14'])
    expect(studyDaysMissed(monday22h, tuesday20h)).toEqual([])
  })
})

describe('habit on the Brasília calendar', () => {
  it('grows the streak from Monday 22h to Tuesday 20h', () => {
    expect(advanceStreak({ lastStudyDate: monday22h, streak: 3, best: 3, restDays: [] }, tuesday20h).streak).toBe(4)
  })

  it('keeps the streak the same across the 21h turn', () => {
    expect(advanceStreak({ lastStudyDate: monday2059, streak: 3, best: 3, restDays: [] }, monday2101).streak).toBe(3)
  })

  it('starts a new daily XP count on Tuesday 20h after Monday 22h, but not across 21h', () => {
    expect(xpEarnedToday({ dailyXp: 15, dailyXpDate: monday22h }, tuesday20h)).toBe(0)
    expect(xpEarnedToday({ dailyXp: 15, dailyXpDate: monday2059 }, monday2101)).toBe(15)
  })

  it('names the day off', () => {
    const next = advanceStreak({ lastStudyDate: new Date('2026-12-13T15:00:00Z'), streak: 3, best: 3, restDays: [] }, tuesday20h)
    expect(next).toMatchObject({ streak: 4, newRestDays: ['2026-12-14'] })
  })

  it('shows the streak on the Brasília calendar', () => {
    // Studied Monday 22h; on Wednesday 01:00 UTC (Tuesday 22h in Brasília) the streak is still alive.
    expect(currentStreak({ lastStudyDate: monday22h, streak: 3, bestStreak: 3, frozenDays: ['2026-12-08', '2026-12-09'] }, new Date('2026-12-16T01:00:00Z'))).toBe(3)
  })
})
