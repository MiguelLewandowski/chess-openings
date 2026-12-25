import { Injectable } from '@nestjs/common'
import {
  addDays,
  BUY_PLACES,
  courseLadder,
  coursesOnSale,
  metricsDay,
  startOfDay,
  VISIT_SOURCES,
  type CourseLadder,
} from '@chess-openings/domain'
import { getMetricsExcludedEmails, isCheckoutOpenTo } from '../../common/env'
import { PrismaService } from '../../infrastructure/prisma.service'
import { tallySales } from '../../infrastructure/sale-tally.query'

// Where each course on sale loses people, from its page to the first paid lesson. Reads only the
// lessons at the three steps of the ladder, never the whole history.
@Injectable()
export class CourseLadderService {
  constructor(private readonly prisma: PrismaService) {}

  async read(days: number, now = new Date()): Promise<CourseLadder[]> {
    const [openings, offers, prices] = await Promise.all([
      this.prisma.opening.findMany({
        where: { status: 'PUBLISHED', accessMode: 'PAID' },
        orderBy: { name: 'asc' },
        select: {
          slug: true, name: true, family: true, status: true, accessMode: true, freeLessonCount: true,
          lessons: { where: { retiredAt: null }, select: { id: true, order: true } },
        },
      }),
      this.prisma.courseOffer.findMany({ select: { course: true, buyUrl: true } }),
      // A test key on the public site sells to no reader.
      isCheckoutOpenTo(undefined) ? this.prisma.coursePrice.findMany({ where: { calledOffAt: null }, select: { course: true } }) : [],
    ])
    const onSale = coursesOnSale(openings, offers, prices.map(({ course }) => course))
    if (onSale.length === 0) return []

    const firstDay = addDays(metricsDay(now), -(days - 1))
    const since = startOfDay(firstDay)
    const course = { in: onSale.map((each) => each.course) }
    const lessonId = { in: [...new Set(onSale.flatMap((each) => [...each.first, ...each.lastFree, ...each.firstPaid]))] }
    // Reading a lesson again or reviewing it is not a new step.
    const firstTime = { createdAt: { _min: { gte: since } } }

    const [views, touches, starts, exercises, accesses, sales] = await Promise.all([
      this.prisma.productEvent.groupBy({ by: ['course', 'source'], where: { type: 'COURSE_VIEW', course, day: { gte: firstDay } }, _count: { _all: true } }),
      this.prisma.productEvent.findMany({ where: { type: 'BUY_CLICK', course, day: { gte: firstDay } }, select: { course: true, place: true, visitor: true } }),
      this.prisma.productEvent.groupBy({ by: ['userId', 'lessonId'], where: { type: 'LESSON_START', lessonId }, having: firstTime }),
      this.prisma.exercise.findMany({ where: { lessonId, cardKind: null }, select: { id: true, lessonId: true } }),
      this.prisma.courseAccess.findMany({ where: { course, source: 'CODE' }, select: { userId: true, course: true, grantedAt: true } }),
      Promise.all(onSale.map((each) => tallySales(this.prisma, { course: each.course, createdAt: { gte: since } }))),
    ])
    const practices = await this.prisma.practiceSubmission.groupBy({
      by: ['userId', 'exerciseId'],
      where: { exerciseId: { in: exercises.map((exercise) => exercise.id) } },
      having: firstTime,
    })
    const lessonOf = new Map(exercises.map((exercise) => [exercise.id, exercise.lessonId]))
    const opened = starts.flatMap((row) => (row.userId && row.lessonId ? [{ userId: row.userId, lessonId: row.lessonId }] : []))
    const accounts = await this.prisma.user.findMany({
      where: { id: { in: [...new Set([...opened, ...practices, ...accesses].map((row) => row.userId))] } },
      select: { id: true, email: true, role: true },
    })

    return onSale.map((each, i) => {
      const seen = views.filter((row) => row.course === each.course)
      const touched = touches.filter((row) => row.course === each.course)
      return courseLadder(each, {
        accounts,
        excludedEmails: getMetricsExcludedEmails(),
        viewers: seen.reduce((sum, row) => sum + row._count._all, 0),
        buyers: new Set(touched.map((row) => row.visitor)).size,
        starts: opened,
        practices: practices.map((row) => ({ userId: row.userId, lessonId: lessonOf.get(row.exerciseId) ?? '' })),
        sales: sales[i],
        redeemers: accesses.filter((row) => row.course === each.course).map((row) => ({ userId: row.userId, inPeriod: row.grantedAt >= since })),
        places: BUY_PLACES.map((place) => ({ place, people: touched.filter((row) => row.place === place).length })),
        sources: VISIT_SOURCES.map((source) => ({
          source,
          visitors: seen.filter((row) => row.source === source).reduce((sum, row) => sum + row._count._all, 0),
        })),
      })
    })
  }
}
