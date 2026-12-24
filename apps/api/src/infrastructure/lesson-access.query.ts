import { ForbiddenException } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { canOpenLesson, courseKeyOf, familyNameOf } from '@chess-openings/domain'

// The lessons of paid courses this student cannot open now (bought and lost, or never bought). An
// admin opens any. Almost always empty, so every read that must respect the access can afford it:
// with no paid course in the catalog it stops at the first query.
export async function findLockedLessonIds(db: Prisma.TransactionClient, userId: string): Promise<Set<string>> {
  const paid = await db.opening.findMany({
    where: { accessMode: 'PAID' },
    select: { slug: true, family: true, accessMode: true, freeLessonCount: true, lessons: { where: { retiredAt: null }, select: { id: true, order: true } } },
  })
  if (paid.length === 0) return new Set()

  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true, courseAccesses: { select: { course: true } } } })
  if (user?.role === 'ADMIN') return new Set()
  const owned = new Set(user?.courseAccesses.map((access) => access.course))
  return new Set(
    paid.flatMap(({ lessons, ...opening }) =>
      lessons.map((lesson) => lesson.id).filter((lessonId) => !canOpenLesson({ ...opening, lessons, lessonId, hasAccess: owned.has(courseKeyOf(opening)) })),
    ),
  )
}

// The 403 names the course, so the page can offer to unlock it, in the course's own language.
export function courseLocked(opening: { name: string; slug: string; family: string | null; language: string }): ForbiddenException {
  return new ForbiddenException({
    code: 'COURSE_LOCKED',
    message: 'Esta lição faz parte do curso completo.',
    course: { slug: courseKeyOf(opening), name: opening.family ? familyNameOf(opening.name) : opening.name, language: opening.language },
  })
}
