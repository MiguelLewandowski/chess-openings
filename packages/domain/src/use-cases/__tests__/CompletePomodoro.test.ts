import { describe, it, expect, vi } from 'vitest'
import { CompletePomodoro } from '../CompletePomodoro'
import type { IPomodoroRepository } from '../../repositories/IPomodoroRepository'
import type { IUserRepository } from '../../repositories/IUserRepository'
import { POMODORO_BONUS_XP } from '../../entities/Pomodoro'

const now = new Date(2026, 11, 15, 10, 30)
const startedAt = new Date(2026, 11, 15, 10, 0)
const endedAt = new Date(2026, 11, 15, 10, 25)

function make(practices: number, overlapping = false) {
  const pomodoroRepo: IPomodoroRepository = {
    countPracticesBetween: vi.fn().mockResolvedValue(practices),
    hasCountedOverlap: vi.fn().mockResolvedValue(overlapping),
  }
  const userRepo: IUserRepository = {
    findStreak: vi.fn().mockResolvedValue({
      streak: 2,
      lastStudyDate: now,
      bestStreak: 0,
      frozenDays: [],
      xp: 95,
      dailyXp: 12,
      dailyXpDate: now,
      dailyGoal: 15,
    }),
    updateProgress: vi.fn(),
    saveDailyGoal: vi.fn(),
  }
  return { pomodoroRepo, userRepo }
}

describe('CompletePomodoro', () => {
  it('should pay the bonus into the XP of the day and report the goal and the level', async () => {
    const { pomodoroRepo, userRepo } = make(2)

    const result = await new CompletePomodoro(pomodoroRepo, userRepo).execute({ userId: 'u', startedAt, endedAt }, now)

    expect(result.verdict).toEqual({ counted: true, xp: POMODORO_BONUS_XP })
    expect(result.dailyXp).toBe(12 + POMODORO_BONUS_XP)
    expect(result.levelAfter.level).toBe(2)
    expect(pomodoroRepo.countPracticesBetween).toHaveBeenCalledWith('u', startedAt, endedAt)
  })

  it('should pay nothing and leave the day as it was when no exercise was finished', async () => {
    const { pomodoroRepo, userRepo } = make(0)

    const result = await new CompletePomodoro(pomodoroRepo, userRepo).execute({ userId: 'u', startedAt, endedAt }, now)

    expect(result.verdict).toMatchObject({ counted: false, reason: 'no-practice' })
    expect(result.dailyXp).toBe(12)
  })
})
