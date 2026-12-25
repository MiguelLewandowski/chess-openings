import { Injectable } from '@nestjs/common'
import type { BookLesson, IGameBookRepository } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'
import { findStudiedLines } from '../studied-lines.query'

@Injectable()
export class PrismaGameBookRepository implements IGameBookRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findLessons(userId: string, side: 'white' | 'black'): Promise<BookLesson[]> {
    return (await findStudiedLines(this.prisma, userId)).filter((line) => line.side === side)
  }

  async findNextReview(userId: string, exerciseId: string): Promise<Date | null> {
    const row = await this.prisma.userProgress.findUnique({ where: { userId_exerciseId: { userId, exerciseId } }, select: { nextReview: true } })
    return row?.nextReview ?? null
  }

  async countBroughtBack(userId: string): Promise<number> {
    return this.prisma.userProgress.count({ where: { userId, leftBookAt: { not: null } } })
  }

  // Plain SQL: a game is not a practice of the line, so `updatedAt` stays.
  async bringBack(userId: string, { exerciseId, nextReview }: { exerciseId: string; nextReview: Date }, now: Date): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "UserProgress"
      SET "nextReview" = ${nextReview}, "leftBookAt" = ${now}
      WHERE "userId" = ${userId} AND "exerciseId" = ${exerciseId}`
  }
}
