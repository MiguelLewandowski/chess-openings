import { Injectable } from '@nestjs/common'
import type { AskedQuestion, AssistantSettings, IAssistantUsageRepository, QuestionAllowance } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

class MonthIsOver extends Error {}

@Injectable()
export class PrismaAssistantUsageRepository implements IAssistantUsageRepository {
  constructor(private readonly prisma: PrismaService) {}

  settings(course: string): Promise<AssistantSettings | null> {
    return this.prisma.courseAssistant.findUnique({ where: { course }, select: { enabled: true, ceilingCents: true, instructionsVersion: true } })
  }

  async spentInMonth(course: string, month: string): Promise<number> {
    const { _sum } = await this.prisma.assistantQuestion.aggregate({ where: { course, day: { startsWith: month } }, _sum: { costMicros: true } })
    return _sum.costMicros ?? 0
  }

  // The day's row is locked by its own update until the end: two questions at once are counted one
  // after the other.
  async consume(userId: string, day: string, { perDay, perMonth }: { perDay: number; perMonth: number }): Promise<QuestionAllowance> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const counted = await tx.$executeRaw`
          INSERT INTO "AssistantUsage" ("userId", "day", "count") VALUES (${userId}, ${day}, 1)
          ON CONFLICT ("userId", "day") DO UPDATE SET "count" = "AssistantUsage"."count" + 1
          WHERE "AssistantUsage"."count" < ${perDay}`
        const { _sum } = await tx.assistantUsage.aggregate({ where: { userId, day: { startsWith: day.slice(0, 7) } }, _sum: { count: true } })
        const inMonth = _sum.count ?? 0
        if (counted > 0 && inMonth > perMonth) throw new MonthIsOver()
        if (counted > 0) return 'allowed'
        return inMonth >= perMonth ? 'month_limit' : 'day_limit'
      })
    } catch (error) {
      // Thrown so the count goes back.
      if (error instanceof MonthIsOver) return 'month_limit'
      throw error
    }
  }

  async record(question: AskedQuestion): Promise<void> {
    await this.prisma.assistantQuestion.create({ data: question })
  }
}
