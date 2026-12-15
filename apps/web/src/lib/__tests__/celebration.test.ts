import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, type CompletionCelebration } from '@chess-openings/domain'
import { celebrationHighlights, levelShare } from '@/lib/celebration'
import { MESSAGE_AREAS } from '@/i18n/messages'

const base: CompletionCelebration = {
  xpBreakdown: { base: 10, perfectBonus: 5, comboBonus: 0, total: 15 },
  earlyPractice: false,
  levelBefore: { level: 1, xpIntoLevel: 10, xpForNextLevel: 100 },
  levelAfter: { level: 1, xpIntoLevel: 25, xpForNextLevel: 100 },
  dailyGoal: { xp: 15, goal: 20, ratio: 0.75, reached: false, reachedNow: false },
  streak: 2,
  streakFreezes: 0,
  earnedFreeze: false,
  usedFreezes: 0,
  newAchievements: [],
  course: { completedLessons: 3, totalLessons: 15 },
}

describe('celebrationHighlights', () => {
  it('keeps the fanfare for the big moments', () => {
    expect(celebrationHighlights(base).fanfare).toBe(false)
    expect(celebrationHighlights({ ...base, levelAfter: { level: 2, xpIntoLevel: 5, xpForNextLevel: 200 } }).fanfare).toBe(true)
    expect(celebrationHighlights({ ...base, dailyGoal: { ...base.dailyGoal, reached: true, reachedNow: true } }).fanfare).toBe(true)
    expect(celebrationHighlights({ ...base, newAchievements: ['streak-3'] }).fanfare).toBe(true)
    expect(celebrationHighlights({ ...base, earnedFreeze: true }).fanfare).toBe(true)
  })
})

describe('levelShare', () => {
  it('is the part of the current level already done', () => {
    expect(levelShare({ level: 2, xpIntoLevel: 50, xpForNextLevel: 200 })).toBe(0.25)
  })
})

describe('milestone texts', () => {
  it('names every milestone of the domain in every language', () => {
    for (const locale of ['pt', 'en', 'es'] as const) {
      const items = MESSAGE_AREAS.habit[locale].achievements.items
      for (const { key } of ACHIEVEMENTS) expect(items[key].name.length).toBeGreaterThan(0)
    }
  })
})
