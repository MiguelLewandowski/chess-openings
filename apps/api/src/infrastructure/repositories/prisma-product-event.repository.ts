import { Injectable } from '@nestjs/common'
import type { ProductEventType as PrismaProductEventType } from '@prisma/client'
import type { IProductEventRepository, ProductEvent, ProductEventType, VisitorEventType } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

const TYPE: Record<ProductEventType, PrismaProductEventType> = {
  visit: 'VISIT',
  demo_done: 'DEMO_DONE',
  diagnosis_ready: 'DIAGNOSIS_READY',
  lesson_start: 'LESSON_START',
  signup: 'SIGNUP',
  session_done: 'SESSION_DONE',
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

  countVisitors(type: VisitorEventType, day: string, address: string): Promise<number> {
    return this.prisma.productEvent.count({ where: { type: TYPE[type], day, address } })
  }

  async lessonExists(lessonId: string): Promise<boolean> {
    return (await this.prisma.lesson.count({ where: { id: lessonId } })) > 0
  }
}
