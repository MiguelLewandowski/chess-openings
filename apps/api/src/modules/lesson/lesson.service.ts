import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../infrastructure/prisma.service'
import { canOpenLesson, courseKeyOf, familyNameOf, type LessonDetail } from '@chess-openings/domain'

export interface LessonReader {
  userId: string
  role: string
}

@Injectable()
export class LessonService {
  constructor(private readonly prisma: PrismaService) {}

  // A paid lesson is refused here, on the server: hiding it on the page would not stop anyone
  // from calling the API. The 403 names the course, so the page can offer to unlock it.
  async findById(id: string, reader: LessonReader): Promise<LessonDetail> {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id },
      include: {
        opening: {
          include: {
            lessons: { select: { id: true, title: true, order: true, branch: true }, orderBy: { order: 'asc' } },
          },
        },
        exercises: {
          // Scalars (including cardKind and description) come with include; cards sort after
          // the lesson's theory and main practice.
          include: {
            progress: { where: { userId: reader.userId }, select: { id: true } },
            moves: {
              select: {
                id: true, san: true, fen: true, parentId: true,
                isOpponentResponse: true, coachInsights: true, visualMarkers: true, absoluteCp: true,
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
      accessMode: 'FREE' | 'PAID'
      freeLessonCount: number
      lessons: { id: string; order: number }[]
    },
    reader: LessonReader,
  ): Promise<void> {
    // An admin reviews paid courses without buying them.
    if (opening.accessMode === 'FREE' || reader.role === 'ADMIN') return

    const course = courseKeyOf(opening)
    const access = await this.prisma.courseAccess.findUnique({
      where: { userId_course: { userId: reader.userId, course } },
      select: { id: true },
    })
    const allowed = canOpenLesson({
      accessMode: opening.accessMode,
      freeLessonCount: opening.freeLessonCount,
      lessons: opening.lessons,
      lessonId,
      hasAccess: access !== null,
    })
    if (allowed) return

    throw new ForbiddenException({
      code: 'COURSE_LOCKED',
      message: 'Esta lição faz parte do curso completo.',
      // The language lets the page explain the lock in the course's language, as the rest of it.
      course: { slug: course, name: opening.family ? familyNameOf(opening.name) : opening.name, language: opening.language },
    })
  }
}
