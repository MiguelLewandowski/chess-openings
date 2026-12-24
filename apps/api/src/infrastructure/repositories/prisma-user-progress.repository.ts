import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import { toPawnRank, type IUserProgressRepository, type SM2Result, type StoredProgress } from '@chess-openings/domain'

@Injectable()
export class PrismaUserProgressRepository implements IUserProgressRepository {
  // The Nest-injected client, or a transaction's client: the service builds one per transaction
  // to read and write the same rows under the lock it holds.
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  async findByUserAndExercise(userId: string, exerciseId: string): Promise<StoredProgress | null> {
    const row = await this.prisma.userProgress.findUnique({
      where: { userId_exerciseId: { userId, exerciseId } },
      select: { easinessFactor: true, interval: true, repetitions: true, nextReview: true, rank: true, updatedAt: true, leftBookAt: true },
    })
    if (!row) return null
    const { updatedAt, rank, ...state } = row
    // Only a practice moves `updatedAt`: a game, a merge or a new edition of the course does not.
    return { ...state, rank: toPawnRank(rank), practicedAt: updatedAt }
  }

  async upsert(userId: string, exerciseId: string, data: SM2Result): Promise<void> {
    await this.prisma.userProgress.upsert({
      where: { userId_exerciseId: { userId, exerciseId } },
      create: { userId, exerciseId, ...data },
      update: { ...data },
    })
  }
}
