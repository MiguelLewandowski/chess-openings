import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import type { IPomodoroRepository } from '@chess-openings/domain'

@Injectable()
export class PrismaPomodoroRepository implements IPomodoroRepository {
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  // Practice runs are recorded with an attemptId by the web (PracticeSubmission), which carries
  // the moment of recording.
  countPracticesBetween(userId: string, from: Date, to: Date): Promise<number> {
    return this.prisma.practiceSubmission.count({ where: { userId, createdAt: { gte: from, lte: to } } })
  }

  async hasCountedOverlap(userId: string, from: Date, to: Date): Promise<boolean> {
    const overlap = await this.prisma.pomodoroSession.findFirst({
      where: { userId, startedAt: { lt: to }, endedAt: { gt: from } },
      select: { id: true },
    })
    return overlap !== null
  }
}
