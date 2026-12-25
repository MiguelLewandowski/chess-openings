import type { Prisma } from '@prisma/client'
import { activePaths, type PathKey } from '@chess-openings/domain'
import { findLockedLessonIds } from './lesson-access.query'
import { LINE_LESSON } from './line-lesson.query'

// Shared by the review queue (ProgressService) and the study reminder, so the e-mail counts
// exactly the reviews the student will find when they open the app. The moves chosen outside any
// course are the other half of the day: see findOwnMoves.

// What the student reviews now: the active path of each family, minus the lessons of a paid course
// they cannot open. The progress stays stored, so the reviews come back with the access.
export interface ReviewScope {
  paths: PathKey[]
  lockedLessonIds: ReadonlySet<string>
}

export async function findReviewScope(prisma: Prisma.TransactionClient, userId: string): Promise<ReviewScope> {
  const [paths, lockedLessonIds] = await Promise.all([findActivePaths(prisma, userId), findLockedLessonIds(prisma, userId)])
  return { paths, lockedLessonIds }
}

async function findActivePaths(prisma: Prisma.TransactionClient, userId: string): Promise<PathKey[]> {
  const [chosen, practiced] = await Promise.all([
    prisma.userOpeningChoice.findMany({ where: { userId }, select: { family: true, style: true } }),
    prisma.opening.findMany({
      where: {
        family: { not: null },
        style: { not: null },
        lessons: { some: { exercises: { some: { progress: { some: { userId } } } } } },
      },
      select: { family: true, style: true },
    }),
  ])
  return activePaths(
    chosen,
    practiced.flatMap(({ family, style }) => (family !== null && style !== null ? [{ family, style }] : [])),
  )
}

// The kinds are those of comesBackForReview, listed one by one: `not: 'CRITICAL'` would drop the
// lines too, whose kind is null.
export function dueReviewsWhere(userId: string, { paths, lockedLessonIds }: ReviewScope, now: Date): Prisma.UserProgressWhereInput {
  // No repetitions filter: a lapsed card (SM-2 resets repetitions to 0 on
  // a failure) must still resurface once its 1-day interval elapses. Rows
  // only exist after a real attempt, so there are no untouched cards to leak.
  return {
    userId,
    nextReview: { lte: now },
    exercise: {
      retiredAt: null,
      type: 'PRACTICE',
      OR: [{ cardKind: null }, { cardKind: 'TRAP' }],
      lessonId: { notIn: [...lockedLessonIds] },
      lesson: {
        AND: LINE_LESSON,
        opening: {
          // Only the active path of each family (see activePaths): mixing paths would drill
          // contradictory moves in the same position.
          OR: [{ family: null }, ...paths.map(({ family, style }) => ({ family, style }))],
        },
      },
    },
  }
}
