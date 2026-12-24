import type { Prisma } from '@prisma/client'
import { activePaths, type PathKey } from '@chess-openings/domain'
import type { PrismaService } from './prisma.service'

// Shared by the review queue (ProgressService) and the study reminder, so the e-mail counts
// exactly the reviews the student will find when they open the app.

export async function findActivePaths(prisma: PrismaService, userId: string): Promise<PathKey[]> {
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

export function dueReviewsWhere(userId: string, paths: readonly PathKey[], now: Date): Prisma.UserProgressWhereInput {
  // No repetitions filter: a lapsed card (SM-2 resets repetitions to 0 on
  // a failure) must still resurface once its 1-day interval elapses. Rows
  // only exist after a real attempt, so there are no untouched cards to leak.
  return { ...reviewDeckWhere(userId, paths), nextReview: { lte: now } }
}

// Every card that comes back for review, due or not: the student's deck. The kinds are those of
// comesBackForReview, listed one by one: `not: 'CRITICAL'` would drop the lines too, whose kind
// is null.
export function reviewDeckWhere(userId: string, paths: readonly PathKey[]): Prisma.UserProgressWhereInput {
  return {
    userId,
    exercise: {
      type: 'PRACTICE',
      OR: [{ cardKind: null }, { cardKind: 'TRAP' }],
      lesson: {
        opening: {
          isTutorial: false,
          // Only the active path of each family (see activePaths): mixing paths would drill
          // contradictory moves in the same position.
          OR: [{ family: null }, ...paths.map(({ family, style }) => ({ family, style }))],
        },
      },
    },
  }
}
