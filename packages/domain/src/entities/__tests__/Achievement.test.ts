import { describe, it, expect } from 'vitest'
import { ACHIEVEMENTS, isAchievementKey, nextAchievement, reachedAchievements, type AchievementStats } from '../Achievement'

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

describe('isAchievementKey', () => {
  it('should know the keys it defines', () => {
    expect(isAchievementKey('streak-7')).toBe(true)
    expect(isAchievementKey('made-up')).toBe(false)
  })
})
