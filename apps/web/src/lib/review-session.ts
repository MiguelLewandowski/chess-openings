import type { DueReview } from '@/lib/api-client'

// The day's review session: a fixed number of lines, the most overdue first, the rest left for
// the next days. Only presentation and order: what is due and when it comes back is still the
// domain's SM-2, untouched.

// Twenty a day. One review replays a whole line (about 45 s, see SECONDS_PER_REVIEW), so twenty
// is about 15 minutes: the length of a daily habit, not a chore. Anki defaults to 20 new cards a
// day and warns that a backlog is cleared a little each day, not in one sitting.
export const DAILY_REVIEW_LIMIT = 20

export interface ReviewSession {
  // Lines in today's session (what the main button promises).
  size: number
  // Everything that is due.
  total: number
  // What stays for the next days.
  later: number
}

export function reviewSession(dueCount: number, reviewedToday: number, limit = DAILY_REVIEW_LIMIT): ReviewSession {
  const size = Math.max(0, Math.min(limit - reviewedToday, dueCount))
  return { size, total: dueCount, later: dueCount - size }
}

// After finishing the review `currentId`, the next one of the session and how many are left in
// the day (the next one included). `due` is the list read before this review was saved, oldest
// first; `reviewedToday` already counts the current one.
export function reviewQueueAfter(
  due: DueReview[],
  currentId: string,
  reviewedToday: string[],
  limit = DAILY_REVIEW_LIMIT,
): { next: DueReview | null; left: number } {
  const done = new Set(reviewedToday)
  const others = due.filter((review) => review.exercise.id !== currentId && !done.has(review.exercise.id))
  const left = Math.max(0, Math.min(limit - done.size, others.length))
  return { next: left > 0 ? others[0] : null, left }
}

// The lines reviewed today live in a cookie that dies at the student's own midnight, so the
// server never has to guess the time zone: if the cookie is there, it is today's. The value is
// "<userId>:<exerciseId>,<exerciseId>"; another user on the same browser starts from zero.
export const REVIEWED_TODAY_COOKIE = 'reviewed-today'

export function parseReviewedToday(raw: string | null | undefined, userId: string): string[] {
  if (!raw) return []
  const value = safeDecode(raw)
  const separator = value.indexOf(':')
  if (separator < 0 || value.slice(0, separator) !== userId) return []
  return value.slice(separator + 1).split(',').filter(Boolean)
}

export function addReviewedToday(value: string | null | undefined, userId: string, exerciseId: string): string {
  const ids = parseReviewedToday(value, userId)
  if (!ids.includes(exerciseId)) ids.push(exerciseId)
  return `${userId}:${ids.join(',')}`
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

// The `document.cookie` assignment that adds `exerciseId` to today's list. `cookieHeader` is the
// browser's current `document.cookie`.
export function reviewedTodayCookie(cookieHeader: string, userId: string, exerciseId: string, now: Date): string {
  const current = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${REVIEWED_TODAY_COOKIE}=`))
    ?.slice(REVIEWED_TODAY_COOKIE.length + 1)
  const value = encodeURIComponent(addReviewedToday(current, userId, exerciseId))
  return `${REVIEWED_TODAY_COOKIE}=${value}; path=/; max-age=${secondsUntilMidnight(now)}; samesite=lax`
}

export function secondsUntilMidnight(now: Date): number {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return Math.round((midnight.getTime() - now.getTime()) / 1000)
}
