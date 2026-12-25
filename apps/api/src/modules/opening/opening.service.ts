import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { CatalogCache } from '../../infrastructure/catalog.cache'
import { ChessWrapper } from '../../infrastructure/chess'
import { coverMoves } from '../../infrastructure/course-sheets'
import { PUBLISHED, openableBy } from '../../infrastructure/course-visibility.query'
import { findCourseOffer } from '../../infrastructure/repositories/prisma-course-offer.repository'
import { findPriceNow } from '../../infrastructure/repositories/prisma-course-price.repository'
import { commentOf } from '../../infrastructure/coach-insights'
import { LINE_LESSON } from '../../infrastructure/line-lesson.query'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaOpeningChoiceRepository } from '../../infrastructure/repositories/prisma-opening-choice.repository'
import { ProgressService } from '../progress/progress.service'
import {
  byCatalogOrder,
  ChooseOpeningStyle,
  OPENING_STYLES,
  OpeningFamilyNotFoundError,
  OpeningStyleNotAvailableError,
  canOpenLesson,
  courseKeyOf,
  isPlayedOnce,
  drawOpeningStart,
  familyNameOf,
  isStartingPosition,
  lessonTrack,
  lessonPlanOf,
  OPENING_STARTS,
  openingStartsFromLessons,
  shelfPath,
  studentSide,
  isReplies,
  minutesPerLesson,
  type LessonNote,
  type AccessMode,
  type CourseStatus,
  type LessonSummary,
  type OpeningChoice,
  type OpeningCover,
  type OpeningDetail,
  type OpeningPathSummary,
  type OpeningStart,
  type OpeningStarts,
  type OpeningStyle,
  type OpeningSummary,
  type Language,
} from '@chess-openings/domain'

const OPENING_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  audience: true,
  outcomes: true,
  replies: true,
  styleTags: true,
  isTutorial: true,
  language: true,
  family: true,
  style: true,
  status: true,
  accessMode: true,
  freeLessonCount: true,
  lessons: { where: { retiredAt: null }, select: { id: true, title: true, order: true, branch: true, quickStart: true, part: true }, orderBy: { order: 'asc' } },
} as const

interface OpeningRow {
  id: string
  name: string
  slug: string
  description: string | null
  audience: string | null
  outcomes: string[]
  replies: Prisma.JsonValue
  styleTags: string[]
  isTutorial: boolean
  language: Language
  family: string | null
  style: OpeningStyle | null
  status: CourseStatus
  accessMode: AccessMode
  freeLessonCount: number
  lessons: LessonSummary[]
}

type Choices = Map<string, OpeningStyle>
// The courses the student holds an access to (see courseKeyOf).
type Owned = Set<string>

@Injectable()
export class OpeningService {
  private readonly chooseOpeningStyle: ChooseOpeningStyle

  constructor(
    private readonly prisma: PrismaService,
    private readonly progressService: ProgressService,
    private readonly catalog: CatalogCache,
    choiceRepo: PrismaOpeningChoiceRepository,
  ) {
    this.chooseOpeningStyle = new ChooseOpeningStyle(choiceRepo)
  }

  // The paths of a family become one entry, where its first path stood in the list.
  async findAll(userId?: string): Promise<OpeningSummary[]> {
    const [openings, choices, owned] = await Promise.all([
      this.catalog.remember('openings', () => this.readOpenings()),
      this.findChoices(userId),
      this.findOwned(userId),
    ])
    const families = new Map<string, OpeningRow[]>()
    for (const opening of openings) {
      if (opening.family) families.set(opening.family, [...(families.get(opening.family) ?? []), opening])
    }

    const summaries: OpeningSummary[] = []
    for (const opening of openings) {
      if (!opening.family) {
        summaries.push(plainSummary(opening, owned))
      } else if (families.get(opening.family)?.[0] === opening) {
        summaries.push(familySummary(opening.family, families.get(opening.family) ?? [], choices.get(opening.family) ?? null, owned))
      }
    }
    return summaries
  }

  private async readOpenings(): Promise<OpeningRow[]> {
    // The tutorials (how the pieces move, then the fundamentals) are where a beginner starts, so
    // they lead the catalog. The database sorts by name; they go in the order a beginner takes them.
    const openings = await this.prisma.opening.findMany({ where: PUBLISHED, select: OPENING_SELECT, orderBy: [{ isTutorial: 'desc' }, { name: 'asc' }] })
    return openings.sort(byCatalogOrder)
  }

  // The line of each course's cover: the sheet's or, without one, the main line of its first
  // line lesson. A paid course without a free sample shows nothing of its lessons.
  findCovers(): Promise<OpeningCover[]> {
    return this.catalog.remember('covers', () => this.readCovers())
  }

  // A draft's cover is only for who opened the draft, so it never goes through the catalog's memory.
  private async findCover({ id, access }: OpeningSummary): Promise<OpeningCover | null> {
    const covers = await (access.status === 'DRAFT' ? this.readCovers({ id }) : this.findCovers())
    return covers.find((cover) => cover.openingId === id) ?? null
  }

  private async readCovers(where: Prisma.OpeningWhereInput = PUBLISHED): Promise<OpeningCover[]> {
    const openings = await this.prisma.opening.findMany({
      where,
      orderBy: { slug: 'asc' },
      select: {
        id: true,
        isTutorial: true,
        coverLine: true,
        status: true,
        accessMode: true,
        freeLessonCount: true,
        lessons: {
          where: { part: LINE_LESSON.part, retiredAt: null },
          orderBy: { order: 'asc' },
          take: 1,
          select: {
            order: true,
            branch: true,
            exercises: {
              where: { type: 'THEORY', cardKind: null, retiredAt: null },
              take: 1,
              select: {
                initialFen: true,
                moves: { select: { id: true, san: true, fen: true, parentId: true, isOpponentResponse: true } },
              },
            },
          },
        },
      },
    })

    return openings.flatMap((opening): OpeningCover[] => {
      const lesson = opening.lessons[0]
      const theory = lesson?.exercises[0]
      const line = theory ? mainLine(theory.moves) : []
      if (opening.coverLine) {
        // A tutorial teaches both sides: its cover is seen from White's.
        const side = opening.isTutorial ? 'white' : (studentSide(theory?.initialFen ?? ChessWrapper.STARTING_FEN, line) ?? 'white')
        const moves = coverMoves(opening.coverLine, side)
        if (moves) return [{ openingId: opening.id, initialFen: null, chosen: true, branch: null, moves }]
      }
      const sampled = opening.status === 'DRAFT' || opening.accessMode === 'FREE' || (lesson !== undefined && lesson.order <= opening.freeLessonCount)
      if (opening.isTutorial || !theory || !sampled) return []
      return [{ openingId: opening.id, initialFen: theory.initialFen, chosen: false, branch: lesson.branch, moves: line }]
    })
  }

  // A family slug answers with the family entry; any other slug with that opening. Either way
  // with the trail of the opening it describes, and the student's progress on it.
  async findBySlug(slug: string, userId?: string, role?: string): Promise<OpeningDetail> {
    return this.detail(await this.findSummaryBySlug(slug, userId), userId, role)
  }

  // A draft for the page of its secret link, which has checked the secret. Whole: the link opens it all.
  async findDraft(course: string): Promise<OpeningDetail> {
    return this.detail(await this.findSummaryBySlug(course, undefined, { status: 'DRAFT' }))
  }

  private async detail(summary: OpeningSummary, userId?: string, role?: string): Promise<OpeningDetail> {
    const { status, mode } = summary.access
    const [completed, notebook, cover, offer, price, minutes] = await Promise.all([
      userId ? this.progressService.findCompletedLessonIds(userId, summary.id) : [],
      summary.isTutorial ? null : this.progressService.findNotebook(summary.id, userId),
      this.findCover(summary),
      findCourseOffer(this.prisma, courseKeyOf(summary)),
      status === 'PUBLISHED' && mode === 'PAID' ? findPriceNow(this.prisma, courseKeyOf(summary), role) : null,
      this.findMinutes(summary),
    ])
    // The plan is text of the lesson: a student who lost the access to a paid course stops getting it.
    const open = summary.lessons.filter((lesson) =>
      canOpenLesson({
        status: summary.access.status,
        accessMode: summary.access.mode,
        freeLessonCount: summary.access.freeLessonCount,
        lessons: summary.lessons,
        lessonId: lesson.id,
        hasAccess: summary.access.granted,
      }),
    )
    return { ...summary, track: lessonTrack(summary.lessons, completed), notes: await this.findNotes(open, completed), notebook, cover, offer, price, minutesPerLesson: minutes }
  }

  // Where a game of the course begins: a position chosen by hand for the courses of the house, or
  // else what the lessons of a branch share. `lessonId` is the lesson the reader has just played,
  // whose progress may not be saved (a visitor, a slow connection).
  async findGameStart(slug: string, lessonId?: string, userId?: string): Promise<OpeningStart> {
    const course = await this.findSummaryBySlug(slug, userId)
    const { access, lessons } = course
    const done = userId ? await this.progressService.findCompletedLessonIds(userId, course.id) : []
    const played =
      lessonId !== undefined &&
      canOpenLesson({ status: access.status, accessMode: access.mode, freeLessonCount: access.freeLessonCount, lessons, lessonId, hasAccess: access.granted })
    // A model game or a middlegame position is not an opening to start from.
    const lines = lessons.filter(({ part }) => !isPlayedOnce({ isTutorial: false, part }))
    const studied = lines.filter((lesson) => done.includes(lesson.id) || (played && lesson.id === lessonId)).map((lesson) => lesson.branch)
    // A family answers with the course of the path it follows, under the family's own slug.
    const courseSlug = course.paths.find((path) => path.id === course.id)?.slug ?? course.slug
    // Only from the branches the reader has been through: the lines of the others are the course's.
    const starts = OPENING_STARTS.get(courseSlug) ?? (course.isTutorial ? null : await this.readStarts(lines.filter((lesson) => studied.includes(lesson.branch))))
    if (!starts) throw new NotFoundException('This course has no position to start a game from.')
    return drawOpeningStart(starts, { studied, replies: course.replies }, Math.random)
  }

  private async readStarts(lessons: LessonSummary[]): Promise<OpeningStarts | null> {
    const practices = await this.prisma.exercise.findMany({
      where: { lessonId: { in: lessons.map((lesson) => lesson.id) }, type: 'PRACTICE', cardKind: null, retiredAt: null },
      orderBy: { lesson: { order: 'asc' } },
      select: {
        initialFen: true,
        lesson: { select: { branch: true } },
        moves: { select: { id: true, san: true, fen: true, parentId: true, isOpponentResponse: true } },
      },
    })
    const fromStart = practices.filter(({ initialFen }) => !initialFen || isStartingPosition(initialFen)).map(({ lesson, moves }) => ({ branch: lesson.branch, line: mainLine(moves) }))
    const color = fromStart.length > 0 ? studentSide(ChessWrapper.STARTING_FEN, fromStart[0].line) : null
    return color && openingStartsFromLessons(fromStart.map(({ branch, line }) => ({ branch, line: line.map((move) => move.san) })), color)
  }

  private async findMinutes({ id, access }: OpeningSummary): Promise<number | null> {
    const minutes = await (access.status === 'DRAFT' ? this.readMinutes({ id }) : this.catalog.remember('minutes', () => this.readMinutes()))
    return minutes.get(id) ?? null
  }

  // The theory's main line (its variations are read on demand), the practice and the cards of
  // every lesson. The words are counted in the database: the comments are most of its content.
  private async readMinutes(where: Prisma.OpeningWhereInput = PUBLISHED): Promise<Map<string, number | null>> {
    const openings = await this.prisma.opening.findMany({
      where,
      select: { id: true, lessons: { where: { retiredAt: null }, select: { exercises: { where: { retiredAt: null }, select: { id: true } } } } },
    })
    const exercises = openings.flatMap((o) => o.lessons.flatMap((l) => l.exercises.map((e) => e.id)))
    const rows = await this.prisma.$queryRaw<{ id: string; parentId: string | null; exerciseId: string; words: number }[]>`
      SELECT "id", "parentId", "exerciseId",
             COALESCE(array_length(regexp_split_to_array(NULLIF(trim("coachInsights"->>'comment'), ''), '\\s+'), 1), 0)::int AS "words"
      FROM "Move" WHERE "exerciseId" = ANY(${exercises})`
    const byExercise = new Map<string, typeof rows>()
    for (const row of rows) byExercise.set(row.exerciseId, [...(byExercise.get(row.exerciseId) ?? []), row])
    return new Map(
      openings.map(({ id, lessons }) => {
        const played = lessons.flatMap((l) => l.exercises.flatMap((e) => mainLine(byExercise.get(e.id) ?? [])))
        return [id, minutesPerLesson({ words: played.reduce((sum, move) => sum + move.words, 0), moves: played.length, lessons: lessons.length })]
      }),
    )
  }

  // The plan closing the theory of each completed lesson (only those: the plan of a lesson the
  // student has not reached, or cannot open, is not served).
  private async findNotes(lessons: LessonSummary[], completed: string[]): Promise<LessonNote[]> {
    const readable = lessons.map((lesson) => lesson.id).filter((id) => completed.includes(id))
    if (readable.length === 0) return []
    const moves = await this.prisma.move.findMany({
      where: {
        exercise: { lessonId: { in: readable }, type: 'THEORY', cardKind: null, retiredAt: null },
        coachInsights: { path: ['comment'], string_contains: 'Plan' },
      },
      select: { fen: true, coachInsights: true, exercise: { select: { lessonId: true } } },
    })
    const byLesson = new Map<string, LessonNote>()
    for (const move of moves) {
      const lessonId = move.exercise.lessonId
      const plan = lessonPlanOf(commentOf(move.coachInsights))
      if (plan && !byLesson.has(lessonId)) byLesson.set(lessonId, { lessonId, plan, fen: move.fen })
    }
    return lessons.flatMap((lesson) => byLesson.get(lesson.id) ?? [])
  }

  private async findSummaryBySlug(slug: string, userId?: string, where?: Prisma.OpeningWhereInput): Promise<OpeningSummary> {
    const visible = where ?? (await openableBy(this.prisma, userId))
    const [paths, choices, owned] = await Promise.all([
      this.prisma.opening.findMany({ where: { AND: [visible, { family: slug }] }, select: OPENING_SELECT }),
      this.findChoices(userId),
      this.findOwned(userId),
    ])
    if (paths.length > 0) return familySummary(slug, paths, choices.get(slug) ?? null, owned)

    const opening = await this.prisma.opening.findFirst({ where: { AND: [visible, { slug }] }, select: OPENING_SELECT })
    if (!opening) throw new NotFoundException(`Opening '${slug}' not found.`)
    if (!opening.family) return plainSummary(opening, owned)

    const sisters = await this.prisma.opening.findMany({ where: { AND: [visible, { family: opening.family }] }, select: OPENING_SELECT })
    return { ...plainSummary(opening, owned), paths: toPaths(sisters), chosenStyle: choices.get(opening.family) ?? null }
  }

  async choose(userId: string, family: string, style: OpeningStyle): Promise<OpeningChoice> {
    const visible = await openableBy(this.prisma, userId)
    if ((await this.prisma.opening.count({ where: { AND: [visible, { family }] } })) === 0) {
      throw new NotFoundException(new OpeningFamilyNotFoundError(family).message)
    }
    try {
      return await this.chooseOpeningStyle.execute({ userId, family, style })
    } catch (error) {
      if (error instanceof OpeningFamilyNotFoundError) throw new NotFoundException(error.message)
      if (error instanceof OpeningStyleNotAvailableError) throw new BadRequestException(error.message)
      throw error
    }
  }

  async delete(id: string): Promise<void> {
    const opening = await this.prisma.opening.findUnique({ where: { id } })
    if (!opening) throw new NotFoundException(`Opening '${id}' not found.`)
    await this.prisma.opening.delete({ where: { id } })
    this.catalog.clear()
  }

  private async findOwned(userId?: string): Promise<Owned> {
    if (!userId) return new Set()
    const rows = await this.prisma.courseAccess.findMany({ where: { userId }, select: { course: true } })
    return new Set(rows.map((row) => row.course))
  }

  private async findChoices(userId?: string): Promise<Choices> {
    if (!userId) return new Map()
    const rows = await this.prisma.userOpeningChoice.findMany({ where: { userId }, select: { family: true, style: true } })
    return new Map(rows.map((row) => [row.family, row.style]))
  }
}

// A draft only gets here for who may open it, and then it is whole.
function plainSummary({ status, accessMode, freeLessonCount, replies, ...opening }: OpeningRow, owned: Owned): OpeningSummary {
  return {
    ...opening,
    replies: isReplies(replies) ? replies : {},
    paths: [],
    chosenStyle: null,
    access: { status, mode: accessMode, freeLessonCount, granted: status === 'DRAFT' || owned.has(courseKeyOf(opening)) },
  }
}

function toPaths(openings: OpeningRow[]): OpeningPathSummary[] {
  return openings
    .flatMap((o) => (o.style ? [{ id: o.id, name: o.name, slug: o.slug, style: o.style, lessons: o.lessons }] : []))
    .sort((a, b) => OPENING_STYLES.indexOf(a.style) - OPENING_STYLES.indexOf(b.style))
}

// Name and slug are the family's; the rest describes the active path: the chosen one or,
// without a (still valid) choice, the calmest.
function familySummary(family: string, openings: OpeningRow[], chosenStyle: OpeningStyle | null, owned: Owned): OpeningSummary {
  const paths = toPaths(openings)
  const opening = shelfPath(openings, chosenStyle) ?? openings[0]
  return {
    ...plainSummary(opening, owned),
    name: familyNameOf(opening.name),
    slug: family,
    paths,
    chosenStyle: paths.some((p) => p.style === chosenStyle) ? chosenStyle : null,
  }
}

// The first reply at every node, read the same way the lesson screen reads its tree (in the
// order the database returns the moves), so the cover is the line the lesson plays.
function mainLine<M extends { id: string; parentId: string | null }>(moves: M[]): M[] {
  const line: M[] = []
  let parent: string | null = null
  for (;;) {
    const next: M | undefined = moves.find((move) => move.parentId === parent)
    if (!next) return line
    line.push(next)
    parent = next.id
  }
}
