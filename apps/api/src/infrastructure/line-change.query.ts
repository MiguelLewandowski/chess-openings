import type { Prisma } from '@prisma/client'

// Whether the student has played the line as it is today: only a practice after its last change says so.
export async function playedSinceChange(
  db: Prisma.TransactionClient,
  { userId, exerciseId, lineChangedAt }: { userId: string; exerciseId: string; lineChangedAt: Date | null },
): Promise<boolean> {
  if (lineChangedAt === null) return true
  return (await db.practiceSubmission.count({ where: { userId, exerciseId, createdAt: { gt: lineChangedAt } } })) > 0
}
