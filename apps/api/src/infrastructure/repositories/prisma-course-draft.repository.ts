import { Injectable } from '@nestjs/common'
import { courseKeyOf, familyNameOf, isGuestEmail, type CourseDraftState, type ICourseDraftRepository, type OpenDraftLesson } from '@chess-openings/domain'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import { commentOf } from '../coach-insights'
import { openableBy } from '../course-visibility.query'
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

  async findOpenLesson(userId: string, lessonId: string, fen: string | null): Promise<OpenDraftLesson | null> {
    const lesson = await this.prisma.lesson.findFirst({
      where: { id: lessonId, retiredAt: null, opening: { AND: [await openableBy(this.prisma, userId), { status: 'DRAFT' }] } },
      select: { title: true, opening: { select: { name: true, family: true } } },
    })
    if (!lesson) return null
    const [reader, said] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true } }),
      // The practice has no text of its own: the phrase is the one the theory says at the same position.
      fen ? this.prisma.move.findFirst({ where: { fen, exercise: { lessonId, type: 'THEORY', cardKind: null, retiredAt: null } }, select: { coachInsights: true } }) : null,
    ])
    return {
      course: lesson.opening.family ? familyNameOf(lesson.opening.name) : lesson.opening.name,
      lesson: lesson.title,
      current: commentOf(said?.coachInsights),
      reader: isGuestEmail(reader.email) ? null : reader.name,
    }
  }

  private async first(where: Prisma.OpeningWhereInput): Promise<CourseDraftState | null> {
    const opening = await this.prisma.opening.findFirst({ where, select: { slug: true, family: true, status: true, previewKey: true } })
    return opening && { course: courseKeyOf(opening), status: opening.status, previewKey: opening.previewKey }
  }
}
