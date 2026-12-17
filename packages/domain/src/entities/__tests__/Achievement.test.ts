import { describe, it, expect } from 'vitest'
import { ACHIEVEMENTS, achievementsInProgress, isAchievementKey, nextAchievement, reachedAchievements, type AchievementStats } from '../Achievement'

const none: AchievementStats = { lessonsCompleted: 0, streak: 0, perfectRuns: 0, goalsReached: 0, coursesFinished: 0, level: 1, pomodoros: 0, puzzlesSolved: 0, sparringGames: 0, gameReviews: 0 }

describe('reachedAchievements', () => {
  it('should unlock nothing before any study', () => {
    expect(reachedAchievements(none)).toEqual([])
  })

  it('should unlock the first lesson', () => {
    expect(reachedAchievements({ ...none, lessonsCompleted: 1, streak: 1 })).toEqual(['first-lesson'])
  })

  it('should unlock the first pomodoro', () => {
    expect(reachedAchievements({ ...none, pomodoros: 1 })).toEqual(['pomodoro-1'])
  })

  it('should unlock the games against the engine and the first review', () => {
    expect(reachedAchievements({ ...none, sparringGames: 1 })).toEqual(['first-game'])
    expect(reachedAchievements({ ...none, sparringGames: 10, gameReviews: 1 })).toEqual(['first-game', 'first-review', 'games-10'])
  })

  it('should unlock every milestone whose target the stats reach', () => {
    const keys = reachedAchievements({ ...none, lessonsCompleted: 12, streak: 7, perfectRuns: 1, goalsReached: 1, coursesFinished: 1, level: 5 })
    expect(keys).toEqual(
      expect.arrayContaining(['first-lesson', 'lessons-10', 'streak-3', 'streak-7', 'perfect-run', 'daily-goal', 'course-finished', 'level-5']),
    )
    expect(keys).not.toContain('streak-30')
    expect(keys).not.toContain('lessons-50')
  })
})

describe('nextAchievement', () => {
  it('should point to the closest locked milestone, with how far the student is', () => {
    expect(nextAchievement({ ...none, lessonsCompleted: 8, streak: 1 }, ['first-lesson'])).toEqual({
      key: 'lessons-10',
      current: 8,
      target: 10,
    })
  })

  it('should point a new student to the first lesson, not to a level they start at', () => {
    expect(nextAchievement(none, [])).toMatchObject({ key: 'first-lesson', current: 0, target: 1 })
  })

  it('should skip a milestone already reached even if it was never stored', () => {
    expect(nextAchievement({ ...none, lessonsCompleted: 12, streak: 1 }, [])?.key).not.toMatch(/first-lesson|lessons-10/)
  })

  it('should be null when everything is unlocked', () => {
    expect(nextAchievement(none, ACHIEVEMENTS.map((a) => a.key))).toBeNull()
  })
})

describe('achievementsInProgress', () => {
  it('should list the locked milestones closest to done first, up to the limit', () => {
    const stats = { ...none, lessonsCompleted: 8, streak: 6, level: 3, pomodoros: 4 }
    const unlocked = ['first-lesson', 'streak-3', 'pomodoro-1']
    // streak-7: 6/7 · lessons-10: 8/10 · level-5: 2 of 4 levels climbed · pomodoro-10: 4/10.
    expect(achievementsInProgress(stats, unlocked, 3)).toEqual([
      { key: 'streak-7', current: 6, target: 7 },
      { key: 'lessons-10', current: 8, target: 10 },
      { key: 'level-5', current: 3, target: 5 },
    ])
  })

  it('should start with the same milestone nextAchievement points to', () => {
    const stats = { ...none, lessonsCompleted: 3, streak: 2, level: 2, pomodoros: 1 }
    const unlocked = ['first-lesson', 'pomodoro-1']
    expect(achievementsInProgress(stats, unlocked, 5)[0]).toEqual(nextAchievement(stats, unlocked))
  })

  it('should leave out what is unlocked or already reached', () => {
    const keys = achievementsInProgress({ ...none, lessonsCompleted: 1, streak: 1 }, [], 20).map((a) => a.key)
    expect(keys).not.toContain('first-lesson')
    expect(keys).toHaveLength(ACHIEVEMENTS.length - 1)
  })

  it('should be empty when every milestone is unlocked', () => {
    expect(achievementsInProgress(none, ACHIEVEMENTS.map((a) => a.key), 3)).toEqual([])
  })
})

describe('isAchievementKey', () => {
  it('should know the keys it defines', () => {
    expect(isAchievementKey('streak-7')).toBe(true)
    expect(isAchievementKey('made-up')).toBe(false)
  })
})
