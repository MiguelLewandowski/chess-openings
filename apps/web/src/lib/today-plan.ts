import { INITIAL_SM2_STATE, type ContinueLesson, type Language, type OpeningProgress } from '@chess-openings/domain'
import type { DueReview } from '@/lib/api-client'
import { streakStatus } from './profile'
import { reviewSession } from './review-session'

// The dashboard's "plan for today": a short list of things to do, the first pending one being
// the main action, and what is already done struck at the bottom (like a to-do list on paper).

// One review replays a short line from memory: about 45 seconds. Rounded up, so the promise
// ("about 6 min") is never shorter than the real thing.
export const SECONDS_PER_REVIEW = 45

export function reviewMinutes(count: number): number {
  if (count <= 0) return 0
  return Math.max(1, Math.ceil((count * SECONDS_PER_REVIEW) / 60))
}

export interface CourseCount {
  slug: string
  name: string
  language: Language
  count: number
}

// "5 da Caro-Kann, 2 da Abertura do Bispo": the biggest first, ties by name so the order holds.
export function reviewsByCourse(due: DueReview[]): CourseCount[] {
  const bySlug = new Map<string, CourseCount>()
  for (const { exercise } of due) {
    const { slug, name, language } = exercise.lesson.opening
    const entry = bySlug.get(slug) ?? { slug, name, language, count: 0 }
    entry.count += 1
    bySlug.set(slug, entry)
  }
  return [...bySlug.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

export const reviewHref = (review: DueReview) => `/lessons/${review.exercise.lesson.id}?exercise=${review.exercise.id}`

export type PlanItem =
  // `count` lines in today's session out of `total` due; `later` wait for the next days.
  | { kind: 'review'; count: number; total: number; later: number; minutes: number; courses: CourseCount[]; href: string; done: false }
  | { kind: 'lesson'; lesson: ContinueLesson; href: string; done: false }
  | { kind: 'quiz'; href: string; done: false }
  | { kind: 'diagnosis'; href: string; done: false }
  | { kind: 'library'; href: string; done: false }
  // `later`: still due, left for the next days once today's session is done.
  | { kind: 'reviews-done'; later: number; done: true }
  | { kind: 'studied-today'; done: true }

// first-visit: never studied · reviews: something is due · lesson: reviews done, a lesson next ·
// free: nothing pending to suggest (the library is the way on).
export type PlanStage = 'first-visit' | 'reviews' | 'lesson' | 'free'

export interface TodayPlan {
  stage: PlanStage
  items: PlanItem[]
}

export interface PlanInput {
  streak: number
  lastStudyDate: string | null
  scheduledReviews: number
  styleArchetype: string | null
  continueLesson: ContinueLesson | null
  // Oldest first, as the API sends them.
  due: DueReview[]
  // Reviews already finished today (see review-session); the session counts down from them.
  reviewedToday?: number
  now?: Date
}

export function isFirstVisit(input: Pick<PlanInput, 'lastStudyDate' | 'scheduledReviews'>): boolean {
  return input.lastStudyDate === null && input.scheduledReviews === 0
}

export function buildTodayPlan(input: PlanInput): TodayPlan {
  const { due, continueLesson } = input
  const lessonItem: PlanItem | null = continueLesson
    ? { kind: 'lesson', lesson: continueLesson, href: `/lessons/${continueLesson.lessonId}`, done: false }
    : null

  if (isFirstVisit(input)) {
    const items: PlanItem[] = []
    items.push(lessonItem ?? { kind: 'library', href: '/openings', done: false })
    if (!input.styleArchetype) items.push({ kind: 'quiz', href: '/quiz', done: false })
    items.push({ kind: 'diagnosis', href: '/diagnostico', done: false })
    return { stage: 'first-visit', items }
  }

  const pending: PlanItem[] = []
  const done: PlanItem[] = []

  const session = reviewSession(due.length, input.reviewedToday ?? 0)
  if (session.size > 0) {
    // The session takes the most overdue lines: the API sends them oldest first.
    const today = due.slice(0, session.size)
    pending.push({
      kind: 'review',
      count: session.size,
      total: session.total,
      later: session.later,
      minutes: reviewMinutes(session.size),
      courses: reviewsByCourse(today),
      href: reviewHref(today[0]),
      done: false,
    })
  } else if (due.length > 0 || input.scheduledReviews > 0) {
    done.push({ kind: 'reviews-done', later: session.later, done: true })
  }

  if (lessonItem) pending.push(lessonItem)
  if (pending.length === 0) pending.push({ kind: 'library', href: '/openings', done: false })

  if (streakStatus(input.streak, input.lastStudyDate, input.now) === 'active') {
    done.push({ kind: 'studied-today', done: true })
  }

  const stage: PlanStage = session.size > 0 ? 'reviews' : lessonItem ? 'lesson' : 'free'
  return { stage, items: [...pending, ...done] }
}

// "The one that slipped most": among today's reviews, the lowest SM-2 easiness. The factor only
// drops below its starting value after an imperfect answer, so a review never missed is left out.
export function hardestReview(due: DueReview[]): DueReview | null {
  const missed = due.filter((review) => review.easinessFactor < INITIAL_SM2_STATE.easinessFactor)
  if (missed.length === 0) return null
  return missed.reduce((worst, review) => {
    if (review.easinessFactor !== worst.easinessFactor) return review.easinessFactor < worst.easinessFactor ? review : worst
    return new Date(review.nextReview) < new Date(worst.nextReview) ? review : worst
  })
}

// Tally marks: bundles of five, drawn up to `max` days; the rest is said in words.
export function tallyGroups(count: number, max = 30): { groups: number[]; hidden: number } {
  const drawn = Math.min(Math.max(0, count), max)
  const groups: number[] = []
  for (let left = drawn; left > 0; left -= 5) groups.push(Math.min(5, left))
  return { groups, hidden: Math.max(0, count - drawn) }
}

// "My notebooks": the courses already started, plus the one of the next lesson. The next one
// first, then the most advanced; the finished ones at the end, they are only reread.
export function notebooksInProgress(openings: OpeningProgress[], nextSlug: string | null): OpeningProgress[] {
  const finished = (o: OpeningProgress) => o.totalLessons > 0 && o.completedLessons >= o.totalLessons
  const share = (o: OpeningProgress) => (o.totalLessons === 0 ? 0 : o.completedLessons / o.totalLessons)
  const rank = (o: OpeningProgress) => (o.slug === nextSlug ? 0 : finished(o) ? 2 : 1)

  return openings
    .filter((o) => o.completedLessons > 0 || o.slug === nextSlug)
    .sort((a, b) => rank(a) - rank(b) || share(b) - share(a) || a.name.localeCompare(b.name))
}
