import { Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../../infrastructure/prisma.service'
import { courseLocked, opensCourse } from '../../infrastructure/lesson-access.query'
import { findCourseOffer } from '../../infrastructure/repositories/prisma-course-offer.repository'
import { canOpenLesson, courseKeyOf, knownStretch, mainLine, parseChallenges, practicePathsOf, storedShownPaths, type CourseStatus, type LessonDetail, type LessonLine, type PathNode, type PracticePaths } from '@chess-openings/domain'

export interface LessonReader {
  userId: string
  role: string
}

interface StoredLine {
  initialFen: string | null
  moves: { id: string; parentId: string | null; san: string }[]
}

const sameLine = (a: LessonLine, b: LessonLine): boolean => a.initialFen === b.initialFen && a.sans.join(' ') === b.sans.join(' ')

// The latest practice of an exercise, newest first, is all it takes to know whether it came after the change.
const practicedSince = (lineChangedAt: Date | null, latest: { createdAt: Date } | undefined): boolean =>
  lineChangedAt === null || (latest !== undefined && latest.createdAt > lineChangedAt)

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
    const granted = await this.assertCanOpen(lesson.id, lesson.opening, reader)
    const exercises = lesson.exercises.map(({ progress, ...exercise }) => ({ ...exercise, challenges: parseChallenges(exercise.challenges), played: progress.length > 0 }))
    const practice = lesson.exercises.find((exercise) => exercise.type === 'PRACTICE' && exercise.cardKind === null)
    const changed = practice !== undefined && practice.progress.length > 0 && !(await this.hasPracticedSince(lesson.lineChangedAt, practice.id, reader.userId))
    const [knownMoves, paths] = await Promise.all([this.knownMoves(lesson, reader.userId), this.paths(lesson, reader.userId, changed)])
    const { status, accessMode: mode, freeLessonCount } = lesson.opening
    const opening = { ...lesson.opening, access: { status, mode, freeLessonCount, granted } }
    return { ...lesson, opening, exercises, knownMoves, paths, changed } as unknown as LessonDetail
  }

  private async hasPracticedSince(lineChangedAt: Date | null, exerciseId: string, userId: string): Promise<boolean> {
    if (lineChangedAt === null) return true
    return (await this.prisma.practiceSubmission.count({ where: { userId, exerciseId, createdAt: { gt: lineChangedAt } } })) > 0
  }

  private async knownMoves(
    lesson: { id: string; openingId: string; opening: { lessons: { id: string }[] }; exercises: { initialFen: string | null; moves: (StoredLine['moves'][number] & { isOpponentResponse: boolean })[] }[] },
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
      select: {
        initialFen: true,
        moves: { select: { id: true, parentId: true, san: true } },
        lesson: { select: { lineChangedAt: true } },
        practiceSubmissions: { where: { userId }, select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    })
    // A line that changed after they practised it is not one they know.
    const known = practiced.filter(({ lesson: { lineChangedAt }, practiceSubmissions }) => practicedSince(lineChangedAt, practiceSubmissions[0]))
    const opponentStarts = mainLine(line.moves)[0]?.isOpponentResponse ?? false
    return knownStretch({ line: lineOf(line), opponentStarts, firstOfCourse, practiced: known.map(lineOf) })
  }

  private async paths(
    { opening, exercises }: { opening: { isTutorial: boolean }; exercises: (StoredLine & { id: string; type: string; cardKind: string | null; progress: unknown[]; moves: PathNode[] })[] },
    userId: string,
    changed: boolean,
  ): Promise<PracticePaths | null> {
    const theory = exercises.find((exercise) => exercise.type === 'THEORY')
    const practice = exercises.find((exercise) => exercise.type === 'PRACTICE' && exercise.cardKind === null)
    if (opening.isTutorial || !theory || !practice || !sameLine(lineOf(theory), lineOf(practice))) return null

    const started = practice.progress.length > 0
    const runs = started
      ? await this.prisma.practiceSubmission.findMany({ where: { userId, exerciseId: practice.id, OR: [{ path: { not: null } }, { shown: { not: Prisma.DbNull } }] }, select: { path: true, shown: true } })
      : []
    const seen = runs.flatMap(({ path, shown }) => [...(path ? [path] : []), ...storedShownPaths(shown)])
    return practicePathsOf(theory.moves, { practiced: started && !changed, runs: seen.map((sans) => sans.split(' ')) }, Math.random)
  }

  // Whether the reader holds the course; throws when they cannot open the lesson.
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
  ): Promise<boolean> {
    if (opening.accessMode === 'FREE' && opening.status === 'PUBLISHED') return false

    const course = courseKeyOf(opening)
    const access = await this.prisma.courseAccess.findUnique({
      where: { userId_course: { userId: reader.userId, course } },
      select: { id: true },
    })
    const hasAccess = opensCourse({ role: reader.role, owned: new Set(access ? [course] : []) }, opening)
    const allowed = canOpenLesson({
      status: opening.status,
      accessMode: opening.accessMode,
      freeLessonCount: opening.freeLessonCount,
      lessons: opening.lessons,
      lessonId,
      hasAccess,
    })
    if (allowed) return hasAccess

    // Saying it is locked would tell that the draft exists.
    if (opening.status === 'DRAFT') throw new NotFoundException(`Lesson '${lessonId}' not found.`)
    throw courseLocked(opening, await findCourseOffer(this.prisma, course))
  }
}
