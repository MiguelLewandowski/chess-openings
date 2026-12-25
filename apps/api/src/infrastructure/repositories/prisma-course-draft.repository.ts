import { Injectable } from '@nestjs/common'
import { courseKeyOf, familyNameOf, type CourseDraftState, type ICourseDraftRepository } from '@chess-openings/domain'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import { visibleTo } from '../course-visibility.query'
import { courseWhere } from './prisma-course-access.repository'

@Injectable()
export class PrismaCourseDraftRepository implements ICourseDraftRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(course: string): Promise<CourseDraftState | null> {
    return this.first(courseWhere(course))
  }

  findByPreviewKey(previewKey: string): Promise<CourseDraftState | null> {
    return this.first({ previewKey })
  }

  async save({ course, status, previewKey }: CourseDraftState): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.opening.updateMany({ where: courseWhere(course), data: { status, previewKey } }),
      this.prisma.courseAccess.deleteMany({ where: { course, source: 'PREVIEW' } }),
    ])
  }

  async findOpenLesson(userId: string, lessonId: string): Promise<{ course: string; lesson: string } | null> {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, retiredAt: null, opening: { AND: [await visibleTo(this.prisma, userId), { status: 'DRAFT' }] } },
      select: { title: true, opening: { select: { name: true, family: true } } },
    })
    return lesson && { course: lesson.opening.family ? familyNameOf(lesson.opening.name) : lesson.opening.name, lesson: lesson.title }
  }

  private async first(where: Prisma.OpeningWhereInput): Promise<CourseDraftState | null> {
    const opening = await this.prisma.opening.findFirst({ where, select: { slug: true, family: true, status: true, previewKey: true } })
    return opening && { course: courseKeyOf(opening), status: opening.status, previewKey: opening.previewKey }
  }
}
