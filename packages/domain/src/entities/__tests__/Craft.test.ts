import { describe, it, expect } from 'vitest'
import { CRAFTS, craftForLevel, craftProgress, xpToReachLevel } from '../Craft'
import { levelFromXp } from '../Level'

describe('xpToReachLevel', () => {
  it('should be the XP at which levelFromXp starts that level', () => {
    for (const level of [1, 2, 3, 5, 7, 10, 14]) {
      const xp = xpToReachLevel(level)
      expect(levelFromXp(xp).level).toBe(level)
      if (xp > 0) expect(levelFromXp(xp - 1).level).toBe(level - 1)
    }
  })
})

describe('craftForLevel', () => {
  it('should name the five crafts in order, from apprentice to master', () => {
    expect(CRAFTS.map((c) => c.key)).toEqual(['apprentice', 'copyist', 'annotator', 'reviewer', 'master'])
  })

  it('should map the numeric levels onto the crafts', () => {
    const byLevel = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 25].map((level) => [level, craftForLevel(level).key]))
    expect(byLevel).toEqual({
      1: 'apprentice',
      2: 'apprentice',
      3: 'copyist',
      4: 'copyist',
      5: 'annotator',
      6: 'annotator',
      7: 'reviewer',
      8: 'reviewer',
      9: 'reviewer',
      10: 'master',
      11: 'master',
      25: 'master',
    })
  })

  it('should start the crafts on the levels the milestones already reward (5 and 10)', () => {
    expect(craftForLevel(5).minLevel).toBe(5)
    expect(craftForLevel(10).minLevel).toBe(10)
  })

  it('should treat a level below 1 as the first craft', () => {
    expect(craftForLevel(0).key).toBe('apprentice')
  })
})

describe('craftProgress', () => {
  it('should place a new student as apprentice with the copyist next', () => {
    expect(craftProgress(0)).toEqual({ craft: 'apprentice', index: 0, next: 'copyist', xpFloor: 0, xpNext: 300, share: 0 })
  })

  it('should measure the way between the current craft and the next one', () => {
    // Copyist starts at level 3 (300 XP), annotator at level 5 (1,000 XP): 380 XP is 80 of 700.
    const progress = craftProgress(380)
    expect(progress).toMatchObject({ craft: 'copyist', index: 1, next: 'annotator', xpFloor: 300, xpNext: 1000 })
    expect(progress.share).toBeCloseTo(80 / 700)
  })

  it('should change craft exactly at the threshold', () => {
    expect(craftProgress(999).craft).toBe('copyist')
    expect(craftProgress(1000).craft).toBe('annotator')
  })

  it('should keep the master full, with nothing after it', () => {
    expect(craftProgress(xpToReachLevel(10))).toEqual({ craft: 'master', index: 4, next: null, xpFloor: 4500, xpNext: null, share: 1 })
    expect(craftProgress(99_999).share).toBe(1)
  })
})
