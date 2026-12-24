import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS, type CompletionCelebration } from '@chess-openings/domain'
import { celebrationHighlights, closingProgress, levelShare, runCost, xpParts, xpRule } from '@/lib/celebration'
import { MESSAGE_AREAS } from '@/i18n/messages'

const base: CompletionCelebration = {
  xpBreakdown: { kind: 'new', base: 10, perfectBonus: 5, correctionBonus: 0, comboBonus: 0, total: 15 },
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

describe('xpParts', () => {
  it('names the base by the kind of run and lists only the bonuses that paid', () => {
    expect(xpParts(base.xpBreakdown)).toEqual([
      { part: 'new', xp: 10 },
      { part: 'perfect', xp: 5 },
    ])
  })

  it('shows the corrected mistakes of a review as their own part', () => {
    expect(xpParts({ kind: 'hardReview', base: 6, perfectBonus: 0, correctionBonus: 4, comboBonus: 2, total: 12 })).toEqual([
      { part: 'hardReview', xp: 6 },
      { part: 'correction', xp: 4 },
      { part: 'combo', xp: 2 },
    ])
  })
})

describe('xpRule', () => {
  it('takes the numbers of the rule from the domain, so the explanation cannot drift', () => {
    expect(xpRule()).toEqual({ newMax: 15, newBase: 10, perfect: 5, hardMax: 10, firmMax: 5, corrected: 2, comboMax: 3 })
  })
})

describe('closingProgress', () => {
  it('shows the level only when the run went up a level', () => {
    const up = { ...base, levelAfter: { level: 2, xpIntoLevel: 5, xpForNextLevel: 200 } }
    expect(closingProgress(up)).toEqual({ kind: 'levelUp', level: 2 })
  })

  it('otherwise shows the day goal, reached or not', () => {
    expect(closingProgress(base)).toEqual({ kind: 'goal', xp: 15, goal: 20, ratio: 0.75, reached: false })
    const reached = { ...base, dailyGoal: { xp: 25, goal: 20, ratio: 1, reached: true, reachedNow: true } }
    expect(closingProgress(reached)).toEqual({ kind: 'goal', xp: 25, goal: 20, ratio: 1, reached: true })
  })

  it('celebrates the goal once a day: a run after it was reached says nothing about it', () => {
    const later = { ...base, dailyGoal: { xp: 41, goal: 20, ratio: 1, reached: true, reachedNow: false } }
    expect(closingProgress(later)).toBeNull()
    expect(closingProgress({ ...later, levelAfter: { level: 2, xpIntoLevel: 5, xpForNextLevel: 200 } })).toEqual({ kind: 'levelUp', level: 2 })
  })
})

describe('runCost', () => {
  const m = MESSAGE_AREAS.chess.pt.result

  it('says nothing about a clean run', () => {
    expect(runCost(m, 'pt', 0, 0)).toBeNull()
  })

  it('names only what happened', () => {
    expect(runCost(m, 'pt', 0, 1)).toBe('1 dica.')
    expect(runCost(m, 'pt', 2, 0)).toBe('2 erros.')
    expect(runCost(m, 'pt', 1, 3)).toBe('1 erro e 3 dicas.')
  })
})
