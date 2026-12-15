import { describe, it, expect, vi } from 'vitest'
import { InvalidDailyGoalError, SetDailyGoal } from '../SetDailyGoal'
import type { IUserRepository } from '../../repositories/IUserRepository'

function makeRepo(): IUserRepository {
  return {
    findStreak: vi.fn(),
    updateProgress: vi.fn(),
    saveDailyGoal: vi.fn().mockResolvedValue(undefined),
  }
}

describe('SetDailyGoal', () => {
  it('should save one of the offered goals', async () => {
    const repo = makeRepo()

    await expect(new SetDailyGoal(repo).execute('user-1', 30)).resolves.toBe(30)
    expect(repo.saveDailyGoal).toHaveBeenCalledWith('user-1', 30)
  })

  it('should refuse a goal outside the options and save nothing', async () => {
    const repo = makeRepo()

    await expect(new SetDailyGoal(repo).execute('user-1', 15)).rejects.toBeInstanceOf(InvalidDailyGoalError)
    expect(repo.saveDailyGoal).not.toHaveBeenCalled()
  })
})
