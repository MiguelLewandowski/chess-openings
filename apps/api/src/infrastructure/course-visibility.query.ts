import type { Prisma } from '@prisma/client'

// The one rule about drafts, as the condition every query of courses starts from: a draft does not
// exist for whoever holds no access to it. A new route that lists or opens a course uses one of
// these two; test/draft-course.e2e-spec.ts walks every GET route and fails when one forgets.

// What is the same for everyone: the catalog, the covers, the diagnosis, the trail.
export const PUBLISHED = { status: 'PUBLISHED' } as const satisfies Prisma.OpeningWhereInput

// What one student may see: the published courses and those they hold, drafts opened by their
// secret link included.
export async function visibleTo(db: Prisma.TransactionClient, userId?: string): Promise<Prisma.OpeningWhereInput> {
  if (!userId) return PUBLISHED
  const held = await db.courseAccess.findMany({ where: { userId }, select: { course: true } })
  if (held.length === 0) return PUBLISHED
  const courses = held.map((access) => access.course)
  return { OR: [PUBLISHED, { family: { in: courses } }, { family: null, slug: { in: courses } }] }
}
