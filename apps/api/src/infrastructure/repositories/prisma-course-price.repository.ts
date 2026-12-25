import { Injectable } from '@nestjs/common'
import type { CoursePrice, ICoursePriceRepository } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

export const PRICE_COLUMNS = { course: true, currency: true, amount: true, presaleAmount: true, presaleEndsOn: true, arrivesOn: true, calledOffAt: true } as const

@Injectable()
export class PrismaCoursePriceRepository implements ICoursePriceRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(course: string): Promise<CoursePrice | null> {
    return this.prisma.coursePrice.findUnique({ where: { course }, select: PRICE_COLUMNS })
  }
}
