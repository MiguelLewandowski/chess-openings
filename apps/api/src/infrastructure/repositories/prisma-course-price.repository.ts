import { Injectable } from '@nestjs/common'
import { priceNow, type CoursePrice, type ICoursePriceRepository, type PriceNow } from '@chess-openings/domain'
import type { Prisma } from '@prisma/client'
import { isCheckoutOpenTo } from '../../common/env'
import { PrismaService } from '../prisma.service'
import { courseWhere } from './prisma-course-access.repository'
import { lockPurchasesOf } from './prisma-course-purchase.repository'

export const PRICE_COLUMNS = { course: true, currency: true, amount: true, presaleAmount: true, presaleEndsOn: true, arrivesOn: true, calledOffAt: true } as const

@Injectable()
export class PrismaCoursePriceRepository implements ICoursePriceRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(course: string): Promise<CoursePrice | null> {
    return this.prisma.coursePrice.findUnique({ where: { course }, select: PRICE_COLUMNS })
  }

  async isSellable(course: string): Promise<boolean> {
    return (await this.prisma.opening.count({ where: { ...courseWhere(course), status: 'PUBLISHED', accessMode: 'PAID' } })) > 0
  }

  async save(price: CoursePrice, deliveredAt: Date | null): Promise<void> {
    const { course } = price
    await this.prisma.$transaction(async (tx) => {
      await lockPurchasesOf(tx, course)
      if (deliveredAt) await tx.coursePurchase.updateMany({ where: { course, presale: true, deliveredAt: null }, data: { deliveredAt } })
      await tx.coursePrice.upsert({ where: { course }, create: price, update: price })
    })
  }

  async remove(course: string): Promise<void> {
    await this.prisma.coursePrice.deleteMany({ where: { course } })
  }
}

// Reads go straight to the table: the course page and the closed lesson. null when this reader has
// nothing to buy here.
export async function findPriceNow(db: Prisma.TransactionClient, course: string, role: string | undefined): Promise<PriceNow | null> {
  if (!isCheckoutOpenTo(role)) return null
  return priceNow(await db.coursePrice.findUnique({ where: { course }, select: PRICE_COLUMNS }), new Date())
}
