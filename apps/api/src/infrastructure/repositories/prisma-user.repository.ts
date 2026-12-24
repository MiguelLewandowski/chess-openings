import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import type { IUserRepository, UserStreak } from '@chess-openings/domain'

@Injectable()
export class PrismaUserRepository implements IUserRepository {
  // The Nest-injected client, or a transaction's client: the service builds one per transaction
  // to read and write the same rows under the lock it holds.
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  findStreak(userId: string): Promise<UserStreak | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        streak: true,
        lastStudyDate: true,
        bestStreak: true,
        frozenDays: true,
        xp: true,
        dailyXp: true,
        dailyXpDate: true,
        dailyGoal: true,
      },
    })
  }

  async updateProgress(userId: string, streak: number, xpIncrement: number): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { streak, lastStudyDate: new Date(), xp: { increment: xpIncrement } },
    })
  }

  async saveDailyGoal(userId: string, goal: number): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { dailyGoal: goal } })
  }
}
