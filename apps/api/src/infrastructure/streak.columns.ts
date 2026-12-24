import type { Prisma } from '@prisma/client'
import type { StreakAdvance } from '@chess-openings/domain'

// The run of study days as every study write stores it.
export function streakColumns({ streak, best, restDays }: StreakAdvance) {
  return { streak, bestStreak: best, frozenDays: restDays } satisfies Prisma.UserUpdateInput
}
