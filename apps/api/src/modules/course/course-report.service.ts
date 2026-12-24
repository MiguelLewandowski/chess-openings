import { Injectable, NotFoundException } from '@nestjs/common'
import { courseMonth, familyNameOf, monthRange } from '@chess-openings/domain'
import { getMetricsExcludedEmails } from '../../common/env'
import { writeCoursePgn } from '../../infrastructure/course-pgn'
import { PrismaService } from '../../infrastructure/prisma.service'
import { loadStoredOpening } from '../../infrastructure/repositories/content-in-place'
import { courseWhere } from '../../infrastructure/repositories/prisma-course-access.repository'
import type { CourseMonthDto, CoursePgnDto } from './dto/course-report.dto'

// What belongs to the author: the numbers of each month and the course itself, as a file.
@Injectable()
export class CourseReportService {
  constructor(private readonly prisma: PrismaService) {}

  async month(course: string, month: string): Promise<CourseMonthDto> {
    const openings = await this.prisma.opening.findMany({
      where: courseWhere(course),
      orderBy: { name: 'asc' },
      select: {
        slug: true, name: true, family: true,
        lessons: { where: { retiredAt: null }, orderBy: { order: 'asc' }, select: { id: true, title: true } },
      },
    })
    if (openings.length === 0) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: `O curso '${course}' não existe.` })

    const { from, to } = monthRange(month)
    const inMonth = { gte: from, lt: to }
    const lessons = openings.flatMap((opening) =>
      opening.lessons.map(({ id, title }) => ({ id, title: openings.length > 1 ? `${opening.name}: ${title}` : title })))
    const lessonIds = lessons.map((lesson) => lesson.id)

    const [sales, redemptions, starts, practices] = await Promise.all([
      this.prisma.courseSale.groupBy({ by: ['status'], where: { course, createdAt: inMonth }, _count: { _all: true } }),
      this.prisma.courseAccess.count({ where: { course, source: 'CODE', grantedAt: inMonth } }),
      this.prisma.productEvent.findMany({
        where: { type: 'LESSON_START', lessonId: { in: lessonIds }, createdAt: inMonth },
        select: { userId: true, lessonId: true },
      }),
      this.prisma.practiceSubmission.findMany({
        where: { createdAt: inMonth, exercise: { lessonId: { in: lessonIds }, cardKind: null } },
        select: { userId: true, exercise: { select: { lessonId: true } } },
      }),
    ])
    const opened = starts.flatMap(({ userId, lessonId }) => (userId && lessonId ? [{ userId, lessonId }] : []))
    const accounts = await this.prisma.user.findMany({
      where: { id: { in: [...new Set([...opened, ...practices].map((row) => row.userId))] } },
      select: { id: true, email: true, role: true },
    })
    const refunds = sales.find((row) => row.status === 'REVERSED')?._count._all ?? 0
    const report = courseMonth({
      sales: refunds + (sales.find((row) => row.status === 'APPROVED')?._count._all ?? 0),
      refunds,
      redemptions,
      lessons,
      accounts,
      excludedEmails: getMetricsExcludedEmails(),
      starts: opened,
      practices: practices.map(({ userId, exercise }) => ({ userId, lessonId: exercise.lessonId })),
    })
    const [{ name, family }] = openings
    return { ...report, name: family ? familyNameOf(name) : name, files: openings.map((opening) => ({ slug: opening.slug, name: opening.name })) }
  }

  async pgn(slug: string): Promise<CoursePgnDto> {
    const stored = await loadStoredOpening(this.prisma, slug)
    if (!stored) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: `O curso '${slug}' não existe.` })
    return { pgn: writeCoursePgn(stored) }
  }
}
