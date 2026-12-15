import { BadRequestException, Injectable } from '@nestjs/common'
import {
  computeProductMetrics,
  InvalidProductEventError,
  RecordProductEvent,
  type ProductMetrics,
  type RecordProductEventInput,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaProductEventRepository } from '../../infrastructure/repositories/prisma-product-event.repository'
import { DailyVisitorHasher } from '../../infrastructure/services/daily-visitor-hasher'
import { getMetricsExcludedEmails } from '../../common/env'

@Injectable()
export class MetricsService {
  private readonly recordEvent: RecordProductEvent

  constructor(
    private readonly prisma: PrismaService,
    events: PrismaProductEventRepository,
    visitors: DailyVisitorHasher,
  ) {
    this.recordEvent = new RecordProductEvent(events, visitors)
  }

  async record(input: RecordProductEventInput): Promise<{ recorded: boolean }> {
    try {
      return await this.recordEvent.execute(input)
    } catch (error) {
      if (error instanceof InvalidProductEventError) throw new BadRequestException(error.message)
      throw error
    }
  }

  // Read side (CQRS-lite): loads the raw rows and lets the domain count. Everything is loaded
  // on purpose (the app is small and only the owner opens this page): a review or a completed
  // lesson depends on what the person did before the window.
  async read(days: number, now = new Date()): Promise<ProductMetrics> {
    const from = new Date(now.getTime() - (days + 1) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const [users, signups, lessons, starts, practices, progress, visits, firsts] = await Promise.all([
      this.prisma.user.findMany({ select: { id: true, email: true, role: true, createdAt: true } }),
      this.prisma.productEvent.findMany({ where: { type: 'SIGNUP' }, select: { userId: true, createdAt: true } }),
      this.prisma.lesson.findMany({ select: { id: true, title: true, order: true, opening: { select: { name: true } } } }),
      this.prisma.productEvent.findMany({ where: { type: 'LESSON_START' }, select: { userId: true, lessonId: true, createdAt: true } }),
      this.prisma.practiceSubmission.findMany({
        select: { userId: true, exerciseId: true, createdAt: true, exercise: { select: { lessonId: true, cardKind: true } } },
      }),
      this.prisma.userProgress.findMany({
        select: { userId: true, exerciseId: true, updatedAt: true, exercise: { select: { lessonId: true, cardKind: true } } },
      }),
      this.prisma.productEvent.groupBy({ by: ['day'], where: { type: 'VISIT', day: { gte: from } }, _count: { _all: true } }),
      this.prisma.productEvent.groupBy({ by: ['type'], _min: { day: true } }),
    ])

    const registeredAt = new Map(signups.flatMap((s) => (s.userId ? [[s.userId, s.createdAt] as const] : [])))
    const firstDay = (type: 'VISIT' | 'LESSON_START' | 'SIGNUP') => firsts.find((row) => row.type === type)?._min.day ?? null

    return computeProductMetrics({
      now,
      days,
      excludedEmails: getMetricsExcludedEmails(),
      visitsByDay: visits.map((row) => ({ day: row.day, visitors: row._count._all })),
      accounts: users.map((user) => ({ ...user, registeredAt: registeredAt.get(user.id) ?? null })),
      lessons: lessons.map((lesson) => ({ id: lesson.id, title: lesson.title, order: lesson.order, course: lesson.opening.name })),
      lessonStarts: starts.flatMap((row) => (row.userId && row.lessonId ? [{ userId: row.userId, lessonId: row.lessonId, at: row.createdAt }] : [])),
      practices: practices.map((row) => ({
        userId: row.userId,
        exerciseId: row.exerciseId,
        lessonId: row.exercise.lessonId,
        main: row.exercise.cardKind === null,
        at: row.createdAt,
      })),
      progress: progress.map((row) => ({
        userId: row.userId,
        exerciseId: row.exerciseId,
        lessonId: row.exercise.lessonId,
        main: row.exercise.cardKind === null,
        updatedAt: row.updatedAt,
      })),
      trackingSince: { visits: firstDay('VISIT'), lessonStarts: firstDay('LESSON_START'), signups: firstDay('SIGNUP') },
    })
  }
}
