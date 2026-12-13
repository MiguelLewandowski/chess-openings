import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import type { AccessSource, ICourseAccessRepository } from '@chess-openings/domain'

// A course is a family, or the slug of an opening without one (see courseKeyOf).
export const courseWhere = (course: string) => ({ OR: [{ family: course }, { family: null, slug: course }] })

@Injectable()
export class PrismaCourseAccessRepository implements ICourseAccessRepository {
  constructor(private readonly prisma: PrismaService) {}

  async hasAccess(userId: string, course: string): Promise<boolean> {
    const access = await this.prisma.courseAccess.findUnique({ where: { userId_course: { userId, course } }, select: { id: true } })
    return access !== null
  }

  async courseExists(course: string): Promise<boolean> {
    return (await this.prisma.opening.count({ where: courseWhere(course) })) > 0
  }

  async grant(userId: string, course: string, source: AccessSource): Promise<void> {
    await this.prisma.courseAccess.upsert({
      where: { userId_course: { userId, course } },
      create: { userId, course, source },
      update: {},
    })
  }

  async revoke(userId: string, course: string): Promise<void> {
    await this.prisma.courseAccess.deleteMany({ where: { userId, course } })
  }
}
