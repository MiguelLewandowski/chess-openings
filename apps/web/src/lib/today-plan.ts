import { studyDaysBetween, type ContinueLesson, type Language, type Notebook } from '@chess-openings/domain'
import type { DueReview } from '@/lib/api-client'
import { streakStatus } from './profile'
import { reviewSession } from './review-session'

// The dashboard says one thing and offers one button. This decides which, from what the API
// already answered; the page only words it.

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

// Away this long, the day opens on where the notebook was left, with a short session and no
// count of what piled up: a number of overdue lines is a reason to close the page again.
export const AWAY_DAYS = 7
export const COMEBACK_REVIEWS = 6

// Absent, not only null: an API one deploy behind does not send the date.
const awayLong = (lastStudyDate: string | null | undefined, now: Date): boolean => lastStudyDate ? studyDaysBetween(new Date(lastStudyDate), now) >= AWAY_DAYS : false

// The cards of today: what the menu counts and what the dashboard's button starts.
export function reviewsToday(dueCount: number, reviewedToday: number, lastStudyDate: string | null, now: Date = new Date()): number {
  if (awayLong(lastStudyDate, now)) return Math.min(COMEBACK_REVIEWS, dueCount)
  return reviewSession(dueCount, reviewedToday).size
}

export type TodayPage =
  // Nothing was ever studied.
  | { kind: 'first'; lesson: ContinueLesson | null }
  | { kind: 'comeback'; lesson: ContinueLesson | null; reviews: number; first: DueReview | null }
  // Reviews to do. `walkers` are the lines whose pawn can walk, by course; `cards` the rest of the
  // session; `later` what stays for the next days.
  | { kind: 'reviews'; pawns: number; walkers: CourseCount[]; cards: number; later: number; first: DueReview; lesson: ContinueLesson | null }
  | { kind: 'lesson'; lesson: ContinueLesson }
  | { kind: 'done'; lesson: ContinueLesson | null }
  // Nothing due and no lesson left to read.
  | { kind: 'free' }

export interface TodayInput {
  streak: number
  bestStreak: number
  lastStudyDate: string | null
  scheduledReviews: number
  continueLesson: ContinueLesson | null
  // The student's boards: which pawns can walk today.
  notebooks: Pick<Notebook, 'pawns'>[]
  // Oldest first, as the API sends them.
  due: DueReview[]
  // Reviews already finished today (see review-session); the session counts down from them.
  reviewedToday?: number
  now?: Date
}

export function todayPage({ streak, bestStreak, lastStudyDate, scheduledReviews, continueLesson: lesson, notebooks, due, reviewedToday = 0, now = new Date() }: TodayInput): TodayPage {
  if (lastStudyDate === null && scheduledReviews === 0) return { kind: 'first', lesson }

  const session = reviewSession(due.length, reviewedToday)
  if (awayLong(lastStudyDate, now) && (lesson || due.length > 0)) {
    return { kind: 'comeback', lesson, reviews: reviewsToday(due.length, reviewedToday, lastStudyDate, now), first: due[0] ?? null }
  }

  const studiedToday = streakStatus(streak, lastStudyDate, now) === 'active'
  // The run began again today, after a break: the short session was promised to be enough.
  const cameBack = studiedToday && streak === 1 && bestStreak > 1 && reviewedToday >= COMEBACK_REVIEWS
  if (cameBack) return { kind: 'done', lesson }

  if (session.size > 0) {
    // The session takes the most overdue lines: the API sends them oldest first.
    const today = due.slice(0, session.size)
    const canWalk = new Set(notebooks.flatMap((n) => n.pawns.filter((p) => p.canWalk).map((p) => p.lessonId)))
    const walkers = today.filter(({ exercise }) => exercise.cardKind === null && canWalk.has(exercise.lesson.id))
    return { kind: 'reviews', pawns: walkers.length, walkers: reviewsByCourse(walkers), cards: today.length - walkers.length, later: session.later, first: today[0], lesson }
  }

  // The day is done once its reviews are, or once it had a lesson. Not on the very first day of
  // study: one lesson in, the next one is still the best thing to offer.
  if (studiedToday && (reviewedToday > 0 || bestStreak > 1)) return { kind: 'done', lesson }
  return lesson ? { kind: 'lesson', lesson } : { kind: 'free' }
}

// The book whose board opens on the page: the one of the next lesson, unless the pawns of today
// walk only in others. The board shows the pawns the sentence above it speaks of.
export function deskBook<T extends { slug: string }>(notebooks: T[], page: TodayPage, lessonSlug: string | undefined): T | null {
  const walking = page.kind === 'reviews' ? page.walkers.map((course) => course.slug) : []
  const slug = walking.length === 0 || (lessonSlug && walking.includes(lessonSlug)) ? lessonSlug : walking[0]
  return notebooks.find((n) => n.slug === slug) ?? notebooks[0] ?? null
}

// Study days off right before today, while the run still holds: they are said, never charged.
export function daysOffBefore(streak: number, lastStudyDate: string | null, now: Date = new Date()): number {
  if (!lastStudyDate || streak === 0) return 0
  return Math.max(0, studyDaysBetween(new Date(lastStudyDate), now) - 1)
}

// Tally marks: bundles of five, drawn up to `max` days; the rest is said in words.
export function tallyGroups(count: number, max = 30): { groups: number[]; hidden: number } {
  const drawn = Math.min(Math.max(0, count), max)
  const groups: number[] = []
  for (let left = drawn; left > 0; left -= 5) groups.push(Math.min(5, left))
  return { groups, hidden: Math.max(0, count - drawn) }
}
