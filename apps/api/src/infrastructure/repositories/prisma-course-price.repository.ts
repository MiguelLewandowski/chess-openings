import { Injectable } from '@nestjs/common'
import type { CoursePrice, ICoursePriceRepository } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'
import { courseWhere } from './prisma-course-access.repository'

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

  async save(price: CoursePrice): Promise<void> {
    await this.prisma.coursePrice.upsert({ where: { course: price.course }, create: price, update: price })
  }

  async remove(course: string): Promise<void> {
    await this.prisma.coursePrice.deleteMany({ where: { course } })
  }
}
