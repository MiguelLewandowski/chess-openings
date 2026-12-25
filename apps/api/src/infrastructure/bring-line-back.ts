import type { Prisma } from '@prisma/client'

// A line forgotten in a game comes back sooner. Plain SQL: a game is not a practice of the line, so
// `updatedAt` stays.
export async function bringLineBack(prisma: Pick<Prisma.TransactionClient, '$executeRaw'>, userId: string, { exerciseId, nextReview }: { exerciseId: string; nextReview: Date }, now: Date): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "UserProgress"
    SET "nextReview" = ${nextReview}, "leftBookAt" = ${now}
    WHERE "userId" = ${userId} AND "exerciseId" = ${exerciseId}`
}
