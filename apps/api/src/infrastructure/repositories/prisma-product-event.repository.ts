import { Injectable } from '@nestjs/common'
import type { ProductEventType as PrismaProductEventType } from '@prisma/client'
import type { IProductEventRepository, ProductEvent, ProductEventType } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

const TYPE: Record<ProductEventType, PrismaProductEventType> = {
  visit: 'VISIT',
  lesson_start: 'LESSON_START',
  signup: 'SIGNUP',
}

@Injectable()
export class PrismaProductEventRepository implements IProductEventRepository {
  constructor(private readonly prisma: PrismaService) {}

  // The unique `key` makes a repeat a no-op, even when two calls arrive at once.
  async recordOnce(event: ProductEvent): Promise<boolean> {
    const { count } = await this.prisma.productEvent.createMany({
      data: [{ ...event, type: TYPE[event.type] }],
      skipDuplicates: true,
    })
    return count === 1
  }
}
