import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import type { IPomodoroRepository } from '@chess-openings/domain'

@Injectable()
export class PrismaPomodoroRepository implements IPomodoroRepository {
  constructor(private readonly prisma: PrismaService) {}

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
