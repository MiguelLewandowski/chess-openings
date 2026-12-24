import { canOpenLesson, LANGUAGES, type CourseOffer, type Language, type OpeningSummary } from '@chess-openings/domain'
import { format } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'

// The lessons of a paid course the student cannot open yet. The API refuses them anyway (403);
// the page only draws the padlock with the same domain rule.
export function paywalledLessonIds(opening: Pick<OpeningSummary, 'access' | 'lessons'>): Set<string> {
  const { status, mode, freeLessonCount, granted } = opening.access
  return new Set(
    opening.lessons
      .filter((lesson) => !canOpenLesson({ status, accessMode: mode, freeLessonCount, lessons: opening.lessons, lessonId: lesson.id, hasAccess: granted }))
      .map((lesson) => lesson.id),
  )
}

export interface LockedCourse {
  slug: string
  name: string
  // The course language; null from an API that does not send it.
  language: Language | null
  // Where it is sold; null when it is not, or from an API that does not say.
  offer: Pick<CourseOffer, 'buyUrl' | 'priceText'> | null
}

const isLanguage = (value: unknown): value is Language => (LANGUAGES as readonly unknown[]).includes(value)

// The body of the API's 403 for a paid lesson: { code: 'COURSE_LOCKED', course: { slug, name, language } }.
export function lockedCourseFrom(body: unknown): LockedCourse | null {
  if (typeof body !== 'object' || body === null) return null
  const { code, course } = body as { code?: unknown; course?: { offer?: LockedCourse['offer']; slug?: unknown; name?: unknown; language?: unknown } }
  if (code !== 'COURSE_LOCKED' || typeof course?.slug !== 'string' || typeof course.name !== 'string') return null
  return { slug: course.slug, name: course.name, language: isLanguage(course.language) ? course.language : null, offer: course.offer ?? null }
}

export type RedeemErrorCode =
  | 'ACCESS_CODE_INVALID'
  | 'ACCESS_CODE_EXPIRED'
  | 'ACCESS_CODE_EXHAUSTED'
  | 'GUEST_CANNOT_REDEEM'
  | 'TOO_MANY'
  | 'UNKNOWN'

const API_CODES = ['ACCESS_CODE_INVALID', 'ACCESS_CODE_EXPIRED', 'ACCESS_CODE_EXHAUSTED', 'GUEST_CANNOT_REDEEM'] as const

// Why a redeem failed, from the API's status and error code; the screen writes it in its language.
export function redeemErrorCode(status: number, body: unknown): RedeemErrorCode {
  if (status === 429) return 'TOO_MANY'
  const code = typeof body === 'object' && body !== null ? (body as { code?: unknown }).code : undefined
  const known = API_CODES.find((each) => each === code)
  if (known) return known
  // 400: the validation refused the text before looking it up, so it is not a code either.
  if (status === 400) return 'ACCESS_CODE_INVALID'
  return 'UNKNOWN'
}

// The line under "Unlock the full course": how many lessons are free and how many are not.
export function unlockSample(t: Messages['access']['unlock'], free: number, total: number): string {
  if (free === 0) return t.sampleNone
  return format(free === 1 ? t.sampleOne : t.sampleMany, { free, rest: total - free })
}
