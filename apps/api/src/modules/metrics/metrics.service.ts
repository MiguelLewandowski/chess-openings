import { BadRequestException, Injectable } from '@nestjs/common'
import {
  computeProductMetrics,
  InvalidProductEventError,
  metricsDay,
  metricsLookback,
  addDays,
  VISIT_SOURCES,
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
    private readonly visitors: DailyVisitorHasher,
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

  // The days (Brasília) each person did any study that is not a lesson, one row a day.
  private findOtherActivity(since: Date): Promise<{ userId: string; at: Date }[]> {
    return this.prisma.$queryRaw`
      SELECT DISTINCT "userId", date_trunc('day', "at" - interval '3 hours') + interval '3 hours' AS "at"
      FROM (
        SELECT "userId", "createdAt" AS "at" FROM "PuzzleAttempt"
        UNION ALL SELECT "userId", "finishedAt" FROM "PuzzleRushRun"
        UNION ALL SELECT "userId", "createdAt" FROM "SparringGame"
        UNION ALL SELECT "userId", "reviewedAt" FROM "SparringGame"
        UNION ALL SELECT "userId", "createdAt" FROM "CoordinateRound"
        UNION ALL SELECT "userId", "createdAt" FROM "SafetyAttempt"
        UNION ALL SELECT "userId", "createdAt" FROM "GameMistakeAttempt"
        UNION ALL SELECT "userId", "createdAt" FROM "RepertoireAttempt"
      ) study
      WHERE "at" >= ${since}`
  }

  // Read side (CQRS-lite): loads the rows the window needs and lets the domain count. Practices,
  // lesson starts and progress are read from the lookback on (the window, or the oldest weekly
  // cohort); what the people active there practised before it comes as one row per exercise.
  async read(days: number, now = new Date()): Promise<ProductMetrics> {
    const today = metricsDay(now)
    await this.visitors.forgetSaltsBefore(today)
    const since = metricsLookback(now, days)
    const exercise = { select: { lessonId: true, cardKind: true } } as const

    const [starts, practices, recentProgress, signups, visitorEvents, sources, firsts, otherActivity] = await Promise.all([
      this.prisma.productEvent.findMany({
        where: { type: 'LESSON_START', createdAt: { gte: since } },
        select: { userId: true, lessonId: true, createdAt: true },
      }),
      this.prisma.practiceSubmission.findMany({
        where: { createdAt: { gte: since } },
        select: { userId: true, exerciseId: true, createdAt: true, exercise },
      }),
      this.prisma.userProgress.findMany({ where: { updatedAt: { gte: since } }, distinct: ['userId'], select: { userId: true } }),
      this.prisma.productEvent.findMany({ where: { type: 'SIGNUP', createdAt: { gte: since } }, select: { userId: true, createdAt: true } }),
      this.prisma.productEvent.groupBy({
        by: ['type', 'day'],
        where: { type: { in: ['VISIT', 'DEMO_DONE', 'DIAGNOSIS_READY'] }, day: { gte: metricsDay(since) } },
        _count: { _all: true },
      }),
      this.prisma.productEvent.groupBy({
        by: ['source'],
        where: { type: 'VISIT', source: { not: null }, day: { gte: addDays(today, -(days - 1)) } },
        _count: { _all: true },
      }),
      this.prisma.productEvent.groupBy({ by: ['type'], _min: { day: true } }),
      this.findOtherActivity(since),
    ])

    const active = [
      ...new Set([
        ...starts.flatMap((row) => (row.userId ? [row.userId] : [])),
        ...practices.map((row) => row.userId),
        ...recentProgress.map((row) => row.userId),
      ]),
    ]
    const signedUp = signups.flatMap((row) => (row.userId ? [row.userId] : []))

    const [users, progress, before, lessons] = await Promise.all([
      this.prisma.user.findMany({
        where: { OR: [{ createdAt: { gte: since } }, { id: { in: [...active, ...signedUp] } }] },
        select: { id: true, email: true, role: true, createdAt: true },
      }),
      // One row per exercise: whether each active person ever completed a lesson.
      this.prisma.userProgress.findMany({ where: { userId: { in: active } }, select: { userId: true, exerciseId: true, updatedAt: true, exercise } }),
      // Exercises the active people had already practised before the lookback (one row each).
      this.prisma.practiceSubmission.groupBy({ by: ['userId', 'exerciseId'], where: { userId: { in: active }, createdAt: { lt: since } } }),
      this.prisma.lesson.findMany({ select: { id: true, title: true, order: true, opening: { select: { name: true } } } }),
    ])
    const beforeExercises = await this.prisma.exercise.findMany({
      where: { id: { in: [...new Set(before.map((row) => row.exerciseId))] } },
      select: { id: true, lessonId: true, cardKind: true },
    })
    const exerciseById = new Map(beforeExercises.map((row) => [row.id, row]))

    const registeredAt = new Map(signups.flatMap((s) => (s.userId ? [[s.userId, s.createdAt] as const] : [])))
    const byDay = (type: 'VISIT' | 'DEMO_DONE' | 'DIAGNOSIS_READY') =>
      visitorEvents.filter((row) => row.type === type).map((row) => ({ day: row.day, visitors: row._count._all }))
    const firstDay = (type: 'VISIT' | 'LESSON_START' | 'SIGNUP') => firsts.find((row) => row.type === type)?._min.day ?? null

    return computeProductMetrics({
      now,
      days,
      excludedEmails: getMetricsExcludedEmails(),
      visitsByDay: byDay('VISIT'),
      demosByDay: byDay('DEMO_DONE'),
      diagnosesByDay: byDay('DIAGNOSIS_READY'),
      sources: sources.flatMap((row) => {
        const source = VISIT_SOURCES.find((each) => each === row.source)
        return source ? [{ source, visitors: row._count._all }] : []
      }),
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
      practicedBefore: before.flatMap((row) => {
        const known = exerciseById.get(row.exerciseId)
        return known ? [{ userId: row.userId, exerciseId: row.exerciseId, lessonId: known.lessonId, main: known.cardKind === null }] : []
      }),
      otherActivity,
      trackingSince: { visits: firstDay('VISIT'), lessonStarts: firstDay('LESSON_START'), signups: firstDay('SIGNUP') },
    })
  }
}
