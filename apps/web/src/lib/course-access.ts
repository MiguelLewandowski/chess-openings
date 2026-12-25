import { canOpenLesson, LANGUAGES, type AccessCodeStatus, type CourseOffer, type Language, type LessonSummary, type OpeningSummary, type PriceNow } from '@chess-openings/domain'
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

export type CourseOfferSize = 'whole' | 'line'

// Where the end of a lesson leads in a course the student does not have, and how the end offers the
// rest: one line while a free lesson is still ahead (see courseLine); with none, the whole offer in
// the place of the next lesson, which is a door (see courseInvite).
export function afterFreeLesson<L extends LessonSummary>(
  // `access` is missing from an API that does not send it yet (older deploy).
  opening: { access?: OpeningSummary['access']; lessons: readonly L[] },
  lesson: { order: number },
  next: L | undefined,
): { next: L | undefined; offer: CourseOfferSize | null } {
  if (!next || !opening.access) return { next, offer: null }
  const closed = paywalledLessonIds({ access: opening.access, lessons: [...opening.lessons] })
  if (!closed.has(next.id)) return { next, offer: closed.size > 0 ? 'line' : null }
  const ahead = opening.lessons.find((other) => other.order > lesson.order && !closed.has(other.id))
  return ahead ? { next: ahead, offer: 'line' } : { next, offer: 'whole' }
}

// Only the lesson itself sells: never a review or a card, opened by their own address, nor a step of
// the trail.
export function offerAtEnd(rest: CourseOfferSize | null, { requested, fromTrail }: { requested: boolean; fromTrail: boolean }): CourseOfferSize | null {
  return requested || fromTrail ? null : rest
}

export interface LockedCourse {
  slug: string
  name: string
  // The course language; null from an API that does not send it.
  language: Language | null
  // Where it is sold; null when it is not, or from an API that does not say.
  offer: Pick<CourseOffer, 'buyUrl' | 'priceText'> | null
  // What the house charges for it; null when the house does not sell it to this reader.
  price: PriceNow | null
}

const isLanguage = (value: unknown): value is Language => (LANGUAGES as readonly unknown[]).includes(value)

// The body of the API's 403 for a paid lesson: { code: 'COURSE_LOCKED', course: { slug, name, language } }.
export function lockedCourseFrom(body: unknown): LockedCourse | null {
  if (typeof body !== 'object' || body === null) return null
  const { code, course } = body as { code?: unknown; course?: { offer?: LockedCourse['offer']; price?: LockedCourse['price']; slug?: unknown; name?: unknown; language?: unknown } }
  if (code !== 'COURSE_LOCKED' || typeof course?.slug !== 'string' || typeof course.name !== 'string') return null
  return { slug: course.slug, name: course.name, language: isLanguage(course.language) ? course.language : null, offer: course.offer ?? null, price: course.price ?? null }
}

export type RedeemErrorCode =
  | 'ACCESS_CODE_INVALID'
  | 'ACCESS_CODE_EXPIRED'
  | 'ACCESS_CODE_EXHAUSTED'
  | 'ACCESS_CODE_REFUNDED'
  | 'GUEST_CANNOT_REDEEM'
  | 'TOO_MANY'
  | 'UNKNOWN'

const API_CODES = ['ACCESS_CODE_INVALID', 'ACCESS_CODE_EXPIRED', 'ACCESS_CODE_EXHAUSTED', 'ACCESS_CODE_REFUNDED', 'GUEST_CANNOT_REDEEM'] as const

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

const STATUS_PROBLEM = {
  used: 'ACCESS_CODE_EXHAUSTED',
  expired: 'ACCESS_CODE_EXPIRED',
  refunded: 'ACCESS_CODE_REFUNDED',
} as const satisfies Record<Exclude<AccessCodeStatus, 'ready'>, RedeemErrorCode>

/** Why a code looked up before there is an account opens nothing; null when it is good. */
export function codeProblem(status: AccessCodeStatus): RedeemErrorCode | null {
  return status === 'ready' ? null : STATUS_PROBLEM[status]
}

/** The account pages, coming back to the code. Only what fits a safe path (see safeNextPath). */
export function accountHref(page: 'login' | 'register', code: string): string {
  return `/${page}?next=${encodeURIComponent(`/resgatar/${code.replace(/[^A-Za-z0-9-]/g, '')}`)}`
}

// The line under "Unlock the full course": how many lessons are free and how many are not.
export function unlockSample(t: Messages['access']['unlock'], free: number, total: number): string {
  if (free === 0) return t.sampleNone
  return format(free === 1 ? t.sampleOne : t.sampleMany, { free, rest: total - free })
}
