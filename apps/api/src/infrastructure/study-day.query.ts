import { PAWN_HOME, familyNameOf, studyDayStart, toPawnRank, type PawnWalkedToday, type StudyDayReport } from '@chess-openings/domain'
import { dueReviewsWhere, type ReviewScope } from './due-reviews.query'
import { LINE, SIDE, sideOf } from './notebooks.query'
import type { PrismaService } from './prisma.service'
import { findOwnMoves } from './student-repertoire.query'

// What the student's day moved, from the practices of today. Each one keeps the square the pawn
// was left on, so the day goes from the last practice before it to the last one in it. A lesson
// the student can no longer open (a withdrawn draft, a paid course lost) is not told.
export async function findStudyDay(prisma: PrismaService, userId: string, scope: ReviewScope, now: Date = new Date()): Promise<StudyDayReport> {
  const start = studyDayStart(now)
  // Any hour of tomorrow: a line practised in the evening is due in the small hours, not at midnight.
  const endOfTomorrow = new Date(studyDayStart(now, 2).getTime() - 1)
  const [runs, dueNow, dueTomorrow, ownMoves] = await Promise.all([
    prisma.practiceSubmission.findMany({
      where: { userId, createdAt: { gte: start, lte: now }, rank: { not: null }, exercise: { ...LINE, lessonId: { notIn: [...scope.lockedLessonIds] } } },
      select: {
        exerciseId: true,
        rank: true,
        exercise: { select: { ...SIDE, lesson: { select: { id: true, title: true, order: true, opening: { select: { slug: true, name: true, language: true } } } } } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.userProgress.count({ where: dueReviewsWhere(userId, scope, now) }),
    prisma.userProgress.count({ where: dueReviewsWhere(userId, scope, endOfTomorrow) }),
    findOwnMoves(prisma, userId),
  ])
  const today = [...new Map([...runs].reverse().map((run) => [run.exerciseId, run])).values()]
  const before = await prisma.practiceSubmission.findMany({
    where: { userId, exerciseId: { in: today.map((run) => run.exerciseId) }, createdAt: { lt: start } },
    select: { exerciseId: true, rank: true },
    orderBy: { createdAt: 'desc' },
    distinct: ['exerciseId'],
  })
  const left = new Map(before.map((run) => [run.exerciseId, run.rank]))

  const walks = today.flatMap(({ exerciseId, rank, exercise: { lesson, ...line } }): PawnWalkedToday[] => {
    const to = toPawnRank(rank ?? PAWN_HOME)
    // A practice from before pawns existed left no square: where it stood is not known, and a
    // walk is only told when it is sure.
    const from = left.has(exerciseId) ? toPawnRank(left.get(exerciseId) ?? to) : PAWN_HOME
    if (to <= from) return []
    return [{ lessonId: lesson.id, title: lesson.title, order: lesson.order, slug: lesson.opening.slug, name: familyNameOf(lesson.opening.name), language: lesson.opening.language, side: sideOf(line), from, to }]
  })
  const ownBy = (date: Date) => ownMoves.filter((move) => move.nextReview <= date).length
  const ownDue = ownBy(now)
  return {
    walks,
    backTomorrow: dueTomorrow - dueNow + ownBy(endOfTomorrow) - ownDue,
    // They come in the order they are due.
    ownMoves: { due: ownDue, next: ownMoves[ownDue]?.nextReview.toISOString() ?? null },
  }
}
