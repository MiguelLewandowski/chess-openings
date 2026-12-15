import { isDailyGoalOption, type DailyGoalOption } from '../entities/DailyGoal'
import type { IUserRepository } from '../repositories/IUserRepository'

export class InvalidDailyGoalError extends Error {
  constructor(readonly goal: number) {
    super(`A meta diária ${goal} XP não é uma das opções.`)
  }
}

// The student picks how much XP a day to aim for. Only the offered options are accepted.
export class SetDailyGoal {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, goal: number): Promise<DailyGoalOption> {
    if (!isDailyGoalOption(goal)) throw new InvalidDailyGoalError(goal)
    await this.userRepo.saveDailyGoal(userId, goal)
    return goal
  }
}
