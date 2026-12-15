import { describe, it, expect } from 'vitest'
import { deskSummary, toRoman } from '../shell-desk'

const level = { level: 3, xpIntoLevel: 40, xpForNextLevel: 300 }

describe('deskSummary', () => {
  it("counts today's session the way the plan does: done plus what is left, capped at the daily limit", () => {
    const desk = deskSummary({ dueCount: 176, reviewedToday: 5, streak: 6, xp: 340, level })
    expect(desk.reviewsDone).toBe(5)
    expect(desk.pendingReviews).toBe(15)
    expect(desk.reviewsTotal).toBe(20)
  })

  it('has nothing pending when the backlog is smaller than what is left of the day', () => {
    const desk = deskSummary({ dueCount: 3, reviewedToday: 0, streak: 0, xp: 0, level })
    expect(desk).toMatchObject({ reviewsDone: 0, pendingReviews: 3, reviewsTotal: 3 })
  })

  it('reports an empty day when nothing is due and nothing was reviewed', () => {
    const desk = deskSummary({ dueCount: 0, reviewedToday: 0, streak: 2, xp: 120, level })
    expect(desk).toMatchObject({ reviewsDone: 0, pendingReviews: 0, reviewsTotal: 0 })
  })

  it('keeps a finished session as done, with nothing pending', () => {
    const desk = deskSummary({ dueCount: 40, reviewedToday: 20, streak: 7, xp: 500, level })
    expect(desk).toMatchObject({ reviewsDone: 20, pendingReviews: 0, reviewsTotal: 20 })
  })

  it('passes the streak, the XP and the level progress through, with the XP left to the next level', () => {
    const desk = deskSummary({ dueCount: 0, reviewedToday: 0, streak: 6, xp: 340, level })
    expect(desk).toMatchObject({ streak: 6, xp: 340, level: 3, levelPercent: 13, xpToNext: 260 })
  })
})

describe('toRoman', () => {
  it('writes the chapter numbers of the menu', () => {
    expect([1, 2, 3, 4, 5, 9, 10, 14].map(toRoman)).toEqual(['I', 'II', 'III', 'IV', 'V', 'IX', 'X', 'XIV'])
  })
})
