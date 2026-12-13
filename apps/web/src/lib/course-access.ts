import { canOpenLesson, type OpeningSummary } from '@chess-openings/domain'
import { COURSE_ACCESS_COPY } from './course-access-copy'

// The lessons of a paid course the student cannot open yet. The API refuses them anyway (403);
// the page only draws the padlock with the same domain rule.
export function paywalledLessonIds(opening: Pick<OpeningSummary, 'access' | 'lessons'>): Set<string> {
  const { mode, freeLessonCount, granted } = opening.access
  return new Set(
    opening.lessons
      .filter((lesson) => !canOpenLesson({ accessMode: mode, freeLessonCount, lessons: opening.lessons, lessonId: lesson.id, hasAccess: granted }))
      .map((lesson) => lesson.id),
  )
}

export interface LockedCourse {
  slug: string
  name: string
}

// The body of the API's 403 for a paid lesson: { code: 'COURSE_LOCKED', course: { slug, name } }.
export function lockedCourseFrom(body: unknown): LockedCourse | null {
  if (typeof body !== 'object' || body === null) return null
  const { code, course } = body as { code?: unknown; course?: { slug?: unknown; name?: unknown } }
  if (code !== 'COURSE_LOCKED' || typeof course?.slug !== 'string' || typeof course.name !== 'string') return null
  return { slug: course.slug, name: course.name }
}

const { errors } = COURSE_ACCESS_COPY

// What to tell the student when a redeem fails, from the API's status and error code.
export function redeemErrorText(status: number, body: unknown): string {
  if (status === 429) return errors.TOO_MANY
  const code = typeof body === 'object' && body !== null ? (body as { code?: unknown }).code : undefined
  if (code === 'ACCESS_CODE_INVALID' || code === 'ACCESS_CODE_EXPIRED' || code === 'ACCESS_CODE_EXHAUSTED' || code === 'GUEST_CANNOT_REDEEM') {
    return errors[code]
  }
  // 400: the validation refused the text before looking it up, so it is not a code either.
  if (status === 400) return errors.ACCESS_CODE_INVALID
  return errors.UNKNOWN
}
