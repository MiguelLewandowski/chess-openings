import { Injectable } from '@nestjs/common'
import type { CourseRequest, ICourseRequestRepository } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'

@Injectable()
export class PrismaCourseRequestRepository implements ICourseRequestRepository {
  constructor(private readonly prisma: PrismaService) {}

  // The unique index (requester, familyKey, color, day) makes the second request of the day a
  // no-op, even when two clicks arrive at once.
  async recordOnce(request: CourseRequest): Promise<boolean> {
    const { count } = await this.prisma.courseRequest.createMany({ data: [request], skipDuplicates: true })
    return count === 1
  }
}
