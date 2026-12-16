import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import type { GameMistakeState, IGameMistakeRepository, NewGameMistake } from '@chess-openings/domain'

@Injectable()
export class PrismaGameMistakeRepository implements IGameMistakeRepository {
  // The Nest client or a transaction's, like PrismaPuzzleRepository.
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  async saveNew(userId: string, mistakes: NewGameMistake[]): Promise<number> {
    // A card the student already has (same game and move) keeps its schedule.
    const { count } = await this.prisma.gameMistake.createMany({
      data: mistakes.map((m) => ({ userId, ...m })),
      skipDuplicates: true,
    })
    return count
  }

  async findState(userId: string, mistakeId: string): Promise<GameMistakeState | null> {
    const row = await this.prisma.gameMistake.findFirst({
      where: { id: mistakeId, userId },
      select: { id: true, easinessFactor: true, interval: true, repetitions: true, nextReview: true, servedAt: true },
    })
    if (!row) return null
    return {
      id: row.id,
      sm2: { easinessFactor: row.easinessFactor, interval: row.interval, repetitions: row.repetitions, nextReview: row.nextReview },
      servedAt: row.servedAt,
    }
  }
}
