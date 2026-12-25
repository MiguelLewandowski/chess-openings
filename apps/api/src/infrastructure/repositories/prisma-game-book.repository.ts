import { Injectable } from '@nestjs/common'
import type { BookLesson, IGameBookRepository } from '@chess-openings/domain'
import { bringLineBack } from '../bring-line-back'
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

  async bringBack(userId: string, line: { exerciseId: string; nextReview: Date }, now: Date): Promise<void> {
    await bringLineBack(this.prisma, userId, line, now)
  }
}
