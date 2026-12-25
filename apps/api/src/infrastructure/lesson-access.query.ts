import { ForbiddenException, NotFoundException } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { canOpenLesson, courseKeyOf, familyNameOf, type CourseOffer, type CourseStatus, type PriceNow } from '@chess-openings/domain'
import { findCourseOffer } from './repositories/prisma-course-offer.repository'
import { findPriceNow } from './repositories/prisma-course-price.repository'

// The lessons this student cannot open now: of a paid course (bought and lost, or never bought) and
// of a draft. Almost always empty, so every read that must respect the access can afford it: with
// every course free and published it stops at the first query.
//
// `holds`: the lists leave an admin's drafts out; a lesson opened by its address does not.
export async function findLockedLessonIds(db: Prisma.TransactionClient, userId: string, holds: typeof holdsCourse = holdsCourse): Promise<Set<string>> {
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
      const hasAccess = holds({ role: user?.role, owned }, opening)
      return lessons.map((lesson) => lesson.id).filter((lessonId) => !canOpenLesson({ ...opening, lessons, lessonId, hasAccess }))
    }),
  )
}

interface CourseReader {
  role?: string
  owned: ReadonlySet<string>
}

interface HeldCourse {
  slug: string
  family: string | null
  status: CourseStatus
}

// An admin has any published course without buying it. A draft stays out of an admin's own library
// and dashboard, unless opened by its link.
export function holdsCourse({ role, owned }: CourseReader, opening: HeldCourse): boolean {
  return owned.has(courseKeyOf(opening)) || (role === 'ADMIN' && opening.status === 'PUBLISHED')
}

// By its address an admin opens every lesson, drafts included.
export function opensCourse(reader: CourseReader, opening: HeldCourse): boolean {
  return reader.role === 'ADMIN' || holdsCourse(reader, opening)
}

// The 403 names the course, so the page can offer to unlock it, in the course's own language, and
// says where it is sold when the caller knows.
export function courseLocked(
  opening: { name: string; slug: string; family: string | null; language: string },
  offer: CourseOffer | null = null,
  price: PriceNow | null = null,
): ForbiddenException {
  return new ForbiddenException({
    code: 'COURSE_LOCKED',
    message: 'Esta lição faz parte do curso completo.',
    course: {
      slug: courseKeyOf(opening),
      name: opening.family ? familyNameOf(opening.name) : opening.name,
      language: opening.language,
      offer: offer && { buyUrl: offer.buyUrl, priceText: offer.priceText },
      price,
    },
  })
}

export interface LessonReader {
  userId: string
  role: string
}

// Whether the reader holds the course; throws when they cannot open the lesson.
export async function assertCanOpenLesson(
  db: Prisma.TransactionClient,
  lessonId: string,
  opening: {
    name: string
    slug: string
    family: string | null
    language: string
    status: CourseStatus
    accessMode: 'FREE' | 'PAID'
    freeLessonCount: number
    lessons: { id: string; order: number }[]
  },
  reader: LessonReader,
): Promise<boolean> {
  if (opening.accessMode === 'FREE' && opening.status === 'PUBLISHED') return false

  const course = courseKeyOf(opening)
  const access = await db.courseAccess.findUnique({ where: { userId_course: { userId: reader.userId, course } }, select: { id: true } })
  const hasAccess = opensCourse({ role: reader.role, owned: new Set(access ? [course] : []) }, opening)
  if (canOpenLesson({ ...opening, lessonId, hasAccess })) return hasAccess

  // Saying it is locked would tell that the draft exists.
  if (opening.status === 'DRAFT') throw new NotFoundException(`Lesson '${lessonId}' not found.`)
  throw courseLocked(opening, await findCourseOffer(db, course), await findPriceNow(db, course, reader.role))
}
