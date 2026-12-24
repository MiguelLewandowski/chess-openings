import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../infrastructure/prisma.service'
import { courseLocked, holdsCourse } from '../../infrastructure/lesson-access.query'
import { findCourseOffer } from '../../infrastructure/repositories/prisma-course-offer.repository'
import { canOpenLesson, courseKeyOf, type CourseStatus, type LessonDetail } from '@chess-openings/domain'

export interface LessonReader {
  userId: string
  role: string
}

@Injectable()
export class LessonService {
  constructor(private readonly prisma: PrismaService) {}

  // A paid lesson is refused here, on the server: hiding it on the page would not stop anyone
  // from calling the API.
  async findById(id: string, reader: LessonReader): Promise<LessonDetail> {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id, retiredAt: null },
      include: {
        opening: {
          // The secret of the preview link never leaves by a public route.
          omit: { previewKey: true },
          include: {
            lessons: { where: { retiredAt: null }, select: { id: true, title: true, order: true, branch: true, quickStart: true }, orderBy: { order: 'asc' } },
          },
        },
        exercises: {
          where: { retiredAt: null },
          // Scalars (including cardKind and description) come with include; cards sort after
          // the lesson's theory and main practice.
          include: {
            progress: { where: { userId: reader.userId }, select: { id: true } },
            moves: {
              select: {
                id: true, san: true, fen: true, parentId: true,
                isOpponentResponse: true, coachInsights: true, visualMarkers: true, absoluteCp: true, alternatives: true, share: true,
              },
              orderBy: { id: 'asc' },
            },
          },
          orderBy: [{ type: 'asc' }, { id: 'asc' }],
        },
      },
    })

    if (!lesson) throw new NotFoundException(`Lesson '${id}' not found.`)
    await this.assertCanOpen(lesson.id, lesson.opening, reader)
    const exercises = lesson.exercises.map(({ progress, ...exercise }) => ({ ...exercise, played: progress.length > 0 }))
    return { ...lesson, exercises } as unknown as LessonDetail
  }

  private async assertCanOpen(
    lessonId: string,
    opening: {
      name: string
      slug: string
      family: string | null
      language: string
      status: CourseStatus
      accessMode: 'FREE' | 'PAID'
      freeLessonCount: number
      lessons: { id: string; order: number }[]
    },
    reader: LessonReader,
  ): Promise<void> {
    if (opening.accessMode === 'FREE' && opening.status === 'PUBLISHED') return

    const course = courseKeyOf(opening)
    const access = await this.prisma.courseAccess.findUnique({
      where: { userId_course: { userId: reader.userId, course } },
      select: { id: true },
    })
    const allowed = canOpenLesson({
      status: opening.status,
      accessMode: opening.accessMode,
      freeLessonCount: opening.freeLessonCount,
      lessons: opening.lessons,
      lessonId,
      hasAccess: holdsCourse({ role: reader.role, owned: new Set(access ? [course] : []) }, opening),
    })
    if (allowed) return

    // Saying it is locked would tell that the draft exists.
    if (opening.status === 'DRAFT') throw new NotFoundException(`Lesson '${lessonId}' not found.`)
    throw courseLocked(opening, await findCourseOffer(this.prisma, course))
  }
}
