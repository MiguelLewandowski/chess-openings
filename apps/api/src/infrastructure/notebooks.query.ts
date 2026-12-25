import type { Prisma } from '@prisma/client'
import { countPawns, daysAway, familyNameOf, pawnState, toPawnRank, PAWN_HOME, type LessonPawn, type Notebook } from '@chess-openings/domain'
import { dueReviewsWhere, type ReviewScope } from './due-reviews.query'
import { LINE_LESSON } from './line-lesson.query'
import type { PrismaService } from './prisma.service'

// The line of a lesson: what has a pawn.
export const LINE = { type: 'PRACTICE', cardKind: null, retiredAt: null } as const

// Who opens a line says which side the student plays (sideOf).
export const SIDE = {
  initialFen: true,
  moves: { where: { parentId: null }, select: { isOpponentResponse: true }, orderBy: { id: 'asc' }, take: 1 },
} as const

// The courses with a line this student has played.
export const playedBy = (userId: string): Prisma.OpeningWhereInput => ({
  lessons: { some: { ...LINE_LESSON, exercises: { some: { ...LINE, progress: { some: { userId } } } } } },
})

// The boards of the courses asked for, with the student's pawns; without a student every pawn is
// at home. Shared by the opening page and the notebooks of the student. "Due" is asked with the
// very filter of the review queue, so the board, the dashboard and the cards give the same number.
export async function findNotebooks(
  prisma: PrismaService,
  { where = {}, userId, scope = { paths: [], lockedLessonIds: new Set() }, now = new Date() }: { where?: Prisma.OpeningWhereInput; userId?: string; scope?: ReviewScope; now?: Date },
): Promise<Notebook[]> {
  const openings = await prisma.opening.findMany({
    where: { ...where, isTutorial: false },
    select: {
      id: true,
      slug: true,
      name: true,
      language: true,
      lessons: {
        where: { ...LINE_LESSON, retiredAt: null },
        select: {
          id: true,
          title: true,
          order: true,
          exercises: {
            where: LINE,
            select: {
              id: true,
              ...SIDE,
            },
            orderBy: { id: 'asc' },
            take: 1,
          },
        },
        orderBy: { order: 'asc' },
      },
    },
    orderBy: { name: 'asc' },
  })

  const lineIds = openings.flatMap((o) => o.lessons.flatMap((l) => l.exercises.map((e) => e.id)))
  const [rows, dueRows] = userId
    ? await Promise.all([
        prisma.userProgress.findMany({ where: { userId, exerciseId: { in: lineIds } }, select: { exerciseId: true, rank: true, interval: true, nextReview: true, updatedAt: true, leftBookAt: true } }),
        prisma.userProgress.findMany({ where: { AND: [dueReviewsWhere(userId, scope, now), { exerciseId: { in: lineIds } }] }, select: { exerciseId: true } }),
      ])
    : [[], []]
  const progress = new Map(rows.map((row) => [row.exerciseId, row]))
  const due = new Set(dueRows.map((row) => row.exerciseId))

  return openings.map(({ id, slug, name, language, lessons }) => {
    const pawns: LessonPawn[] = lessons.map((lesson) => {
      const exerciseId = lesson.exercises[0]?.id
      const row = exerciseId ? progress.get(exerciseId) : undefined
      return {
        lessonId: lesson.id,
        title: lesson.title,
        order: lesson.order,
        nextReview: row?.nextReview.toISOString() ?? null,
        ...pawnState(row ? toPawnRank(row.rank) : PAWN_HOME, row ? daysAway({ interval: row.interval, practicedAt: row.updatedAt, leftBookAt: row.leftBookAt }, now) : 0, exerciseId ? due.has(exerciseId) : false),
      }
    })
    return { openingId: id, slug, name: familyNameOf(name), language, side: sideOf(lessons[0]?.exercises[0]), pawns, count: countPawns(pawns) }
  })
}

export function sideOf(line: { initialFen: string | null; moves: { isOpponentResponse: boolean }[] } | undefined): 'white' | 'black' {
  const blackOpens = line?.initialFen?.split(' ')[1] === 'b'
  const opponentOpens = line?.moves[0]?.isOpponentResponse ?? false
  return blackOpens === opponentOpens ? 'white' : 'black'
}
