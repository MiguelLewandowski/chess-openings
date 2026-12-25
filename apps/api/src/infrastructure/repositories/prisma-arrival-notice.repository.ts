import { Injectable } from '@nestjs/common'
import { familyNameOf, type ArrivalNotice, type ArrivedCourse, type IArrivalNoticeRepository } from '@chess-openings/domain'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import { courseWhere } from './prisma-course-access.repository'
import { KEPT_PRESALE } from './prisma-course-purchase.repository'

// The buyers who hear that the course arrived. Without an address the account was deleted.
export const TOLD_OF_ARRIVAL = { ...KEPT_PRESALE, email: { not: null } } satisfies Prisma.CoursePurchaseWhereInput

const due = (askedSince: Date, failedBefore: Date) =>
  ({
    ...TOLD_OF_ARRIVAL,
    arrivalToldAt: null,
    arrivalSendingAt: null,
    arrivalAskedAt: { gte: askedSince },
    OR: [{ arrivalFailedAt: null }, { arrivalFailedAt: { lt: failedBefore } }],
  }) satisfies Prisma.CoursePurchaseWhereInput

@Injectable()
export class PrismaArrivalNoticeRepository implements IArrivalNoticeRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findArrived(course: string): Promise<ArrivedCourse | null> {
    const [price, paths] = await Promise.all([
      this.prisma.coursePrice.findUnique({ where: { course }, select: { arrivesOn: true, calledOffAt: true } }),
      this.prisma.opening.findMany({
        where: { ...courseWhere(course), status: 'PUBLISHED', lessons: { some: { retiredAt: null } } },
        take: 2,
        select: { name: true, family: true, lessons: { where: { retiredAt: null }, orderBy: { order: 'asc' }, take: 1, select: { id: true } } },
      }),
    ])
    const [path] = paths
    if (!path || price?.arrivesOn || price?.calledOffAt) return null
    return { name: path.family ? familyNameOf(path.name) : path.name, firstLessonId: paths.length === 1 ? path.lessons[0].id : null }
  }

  async ask(course: string, now: Date, unsureBefore: Date | null): Promise<void> {
    await this.prisma.coursePurchase.updateMany({
      where: {
        ...TOLD_OF_ARRIVAL,
        course,
        arrivalToldAt: null,
        OR: [{ arrivalSendingAt: null }, ...(unsureBefore ? [{ arrivalSendingAt: { lt: unsureBefore } }] : [])],
      },
      data: { arrivalAskedAt: now, arrivalFailedAt: null, arrivalSendingAt: null },
    })
  }

  findToTell(askedSince: Date, failedBefore: Date): Promise<{ paymentId: string; course: string }[]> {
    return this.prisma.coursePurchase.findMany({ where: due(askedSince, failedBefore), orderBy: { paidAt: 'asc' }, select: { paymentId: true, course: true } })
  }

  // One conditional UPDATE: of two at the same time, the second waits for the row and no longer matches.
  async claim(paymentId: string, now: Date, askedSince: Date, failedBefore: Date): Promise<ArrivalNotice | null> {
    const { count } = await this.prisma.coursePurchase.updateMany({ where: { paymentId, ...due(askedSince, failedBefore) }, data: { arrivalSendingAt: now } })
    if (count === 0) return null
    const purchase = await this.prisma.coursePurchase.findUniqueOrThrow({ where: { paymentId }, select: { course: true, email: true, language: true } })
    const sale = await this.prisma.courseSale.findUnique({
      where: { platform_orderId_productId: { platform: 'STRIPE', orderId: paymentId, productId: purchase.course } },
      select: { email: true, code: { select: { code: true, _count: { select: { accesses: true } } } } },
    })
    // The sale's address is the one the administrator corrects.
    const email = sale?.email ?? purchase.email
    if (!email) return null
    return { email, language: purchase.language, code: sale?.code && sale.code._count.accesses === 0 ? sale.code.code : null }
  }

  async setFailed(paymentId: string, now: Date): Promise<void> {
    await this.prisma.coursePurchase.updateMany({ where: { paymentId }, data: { arrivalSendingAt: null, arrivalFailedAt: now } })
  }

  async setTold(paymentId: string, now: Date): Promise<void> {
    await this.prisma.coursePurchase.updateMany({ where: { paymentId }, data: { arrivalToldAt: now } })
  }
}
