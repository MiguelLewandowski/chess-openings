import { ForbiddenException } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { canOpenLesson, courseKeyOf, familyNameOf, type CourseOffer, type CourseStatus } from '@chess-openings/domain'

// The lessons this student cannot open now: of a paid course (bought and lost, or never bought) and
// of a draft. Almost always empty, so every read that must respect the access can afford it: with
// every course free and published it stops at the first query.
export async function findLockedLessonIds(db: Prisma.TransactionClient, userId: string): Promise<Set<string>> {
  const closed = await db.opening.findMany({
    where: { OR: [{ accessMode: 'PAID' }, { status: 'DRAFT' }] },
    select: {
      slug: true,
      family: true,
      status: true,
      accessMode: true,
      freeLessonCount: true,
      lessons: { where: { retiredAt: null }, select: { id: true, order: true } },
    },
  })
  if (closed.length === 0) return new Set()

  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true, courseAccesses: { select: { course: true } } } })
  const owned = new Set(user?.courseAccesses.map((access) => access.course))
  return new Set(
    closed.flatMap(({ lessons, ...opening }) => {
      const hasAccess = holdsCourse({ role: user?.role, owned }, opening)
      return lessons.map((lesson) => lesson.id).filter((lessonId) => !canOpenLesson({ ...opening, lessons, lessonId, hasAccess }))
    }),
  )
}

// An admin opens any published course without buying it. A draft they open by its link, like
// everyone: it then stays out of an admin's own library and dashboard.
export function holdsCourse(
  { role, owned }: { role?: string; owned: ReadonlySet<string> },
  opening: { slug: string; family: string | null; status: CourseStatus },
): boolean {
  return owned.has(courseKeyOf(opening)) || (role === 'ADMIN' && opening.status === 'PUBLISHED')
}

// The 403 names the course, so the page can offer to unlock it, in the course's own language, and
// says where it is sold when the caller knows.
export function courseLocked(
  opening: { name: string; slug: string; family: string | null; language: string },
  offer: CourseOffer | null = null,
): ForbiddenException {
  return new ForbiddenException({
    code: 'COURSE_LOCKED',
    message: 'Esta lição faz parte do curso completo.',
    course: {
      slug: courseKeyOf(opening),
      name: opening.family ? familyNameOf(opening.name) : opening.name,
      language: opening.language,
      offer: offer && { buyUrl: offer.buyUrl, priceText: offer.priceText },
    },
  })
}
