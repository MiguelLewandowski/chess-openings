import { Injectable } from '@nestjs/common'
import type { ProductEventType as PrismaProductEventType } from '@prisma/client'
import { courseKeyOf, type IProductEventRepository, type ProductEvent, type ProductEventType } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

const TYPE: Record<ProductEventType, PrismaProductEventType> = {
  visit: 'VISIT',
  demo_done: 'DEMO_DONE',
  diagnosis_ready: 'DIAGNOSIS_READY',
  course_view: 'COURSE_VIEW',
  buy_click: 'BUY_CLICK',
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

  countVisitors({ type, day, address, course, place }: Parameters<IProductEventRepository['countVisitors']>[0]): Promise<number> {
    return this.prisma.productEvent.count({ where: { type: TYPE[type], day, address, course, place } })
  }

  async lessonExists(lessonId: string): Promise<boolean> {
    return (await this.prisma.lesson.count({ where: { id: lessonId } })) > 0
  }

  async publishedCourse(slug: string): Promise<string | null> {
    const opening = await this.prisma.opening.findFirst({
      where: { status: 'PUBLISHED', isTutorial: false, OR: [{ slug }, { family: slug }] },
      select: { slug: true, family: true },
    })
    return opening && courseKeyOf(opening)
  }
}
