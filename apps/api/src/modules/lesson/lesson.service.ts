import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../../infrastructure/prisma.service'
import { courseLocked, holdsCourse } from '../../infrastructure/lesson-access.query'
import { findCourseOffer } from '../../infrastructure/repositories/prisma-course-offer.repository'
import { canOpenLesson, courseKeyOf, knownStretch, mainLine, type CourseStatus, type LessonDetail, type LessonLine } from '@chess-openings/domain'

export interface LessonReader {
  userId: string
  role: string
}

interface StoredLine {
  initialFen: string | null
  moves: { id: string; parentId: string | null; san: string }[]
}

const lineOf = ({ initialFen, moves }: StoredLine): LessonLine => ({ initialFen, sans: mainLine(moves).map((move) => move.san) })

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
    return { ...lesson, exercises, knownMoves: await this.knownMoves(lesson, reader.userId) } as unknown as LessonDetail
  }

  private async knownMoves(
    lesson: { id: string; openingId: string; opening: { lessons: { id: string }[] }; exercises: StoredLine[] },
    userId: string,
  ): Promise<number> {
    const line = lesson.exercises[0]
    const firstOfCourse = lesson.opening.lessons[0]?.id === lesson.id
    if (!line || firstOfCourse) return 0
    const practiced = await this.prisma.exercise.findMany({
      where: {
        type: 'PRACTICE',
        cardKind: null,
        retiredAt: null,
        lesson: { openingId: lesson.openingId, retiredAt: null, id: { not: lesson.id } },
        progress: { some: { userId } },
      },
      select: { initialFen: true, moves: { select: { id: true, parentId: true, san: true } } },
    })
    return knownStretch({ line: lineOf(line), firstOfCourse, practiced: practiced.map(lineOf) })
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
