import { courseKeyOf, freeSampleLessonIds, type AccessMode, type CourseStatus } from '../entities/CourseAccess'
import type { CourseLadder, CourseLadderStep, CourseLadderStepKey } from '../read-models/metrics.read-model'
import { SMALLEST_GROUP, type SaleTally } from './CourseMonth'
import { isInternalAccount, type BuyPlace, type VisitSource } from './ProductEvent'

// With fewer visitors than this, the step that loses the most is only luck.
export const ENOUGH_VIEWERS = 20

export interface LadderOpening {
  slug: string
  name: string
  family: string | null
  status: CourseStatus
  accessMode: AccessMode
  freeLessonCount: number
  lessons: { id: string; order: number }[]
}

// The lessons the ladder looks at. A course with several paths has one of each per path.
export interface CourseOnSale {
  course: string
  name: string
  first: string[]
  lastFree: string[]
  firstPaid: string[]
}

// Sold on the author's site (`offers`) or by the house (`soldHere`).
export function coursesOnSale(
  openings: readonly LadderOpening[],
  offers: readonly { course: string; buyUrl: string | null }[],
  soldHere: readonly string[] = [],
): CourseOnSale[] {
  const sold = new Set([...soldHere, ...offers.filter((offer) => offer.buyUrl).map((offer) => offer.course)])
  const courses = new Map<string, CourseOnSale>()
  for (const opening of openings) {
    const course = courseKeyOf(opening)
    if (opening.status !== 'PUBLISHED' || opening.accessMode !== 'PAID' || !sold.has(course)) continue
    const known = courses.get(course) ?? { course, name: opening.name, first: [], lastFree: [], firstPaid: [] }
    const free = freeSampleLessonIds(opening.lessons, opening.freeLessonCount)
    const paid = [...opening.lessons].sort((a, b) => a.order - b.order).slice(free.length)
    known.first.push(...free.slice(0, 1))
    known.lastFree.push(...free.slice(-1))
    known.firstPaid.push(...paid.slice(0, 1).map((lesson) => lesson.id))
    courses.set(course, known)
  }
  return [...courses.values()]
}

interface LessonRow {
  userId: string
  lessonId: string
}

export interface CourseLadderInput {
  accounts: { id: string; email: string; role: string }[]
  excludedEmails?: readonly string[]
  // Visitors of the course page and visitors who touched Buy, one a day each.
  viewers: number
  buyers: number
  // Lessons opened, and main lines played to the end, for the first time in the period.
  starts: LessonRow[]
  practices: LessonRow[]
  sales: SaleTally
  // Everyone who opened the course with a code, and whether it was in the period.
  redeemers: { userId: string; inPeriod: boolean }[]
  places: { place: BuyPlace; people: number }[]
  sources: { source: VisitSource; visitors: number }[]
}

/** From the course page to the first paid lesson: how many people got to each step in the period. */
export function courseLadder({ course, name, first, lastFree, firstPaid }: CourseOnSale, input: CourseLadderInput): CourseLadder {
  const people = new Set(input.accounts.filter((account) => !isInternalAccount(account, input.excludedEmails)).map((account) => account.id))
  const who = (rows: LessonRow[], lessonIds: string[]) =>
    new Set(rows.filter((row) => lessonIds.includes(row.lessonId) && people.has(row.userId)).map((row) => row.userId))
  // Playing it to the end counts as starting it: the event of opening the lesson may have been lost.
  const started = new Set([...who(input.starts, first), ...who(input.practices, first)])
  const redeemers = input.redeemers.filter(({ userId }) => people.has(userId))
  const readers = new Set(redeemers.map(({ userId }) => userId))

  const counts: [CourseLadderStepKey, number][] = [
    ['viewed', input.viewers],
    ...(first.length > 0 ? ([['started', started.size], ['finishedFree', who(input.practices, lastFree).size]] as [CourseLadderStepKey, number][]) : []),
    ['touchedBuy', input.buyers],
    ['bought', input.sales.sales],
    ['redeemed', redeemers.filter(({ inPeriod }) => inPeriod).length],
    ['playedPaid', [...who(input.practices, firstPaid)].filter((userId) => readers.has(userId)).length],
  ]
  const steps = counts.map(([key, count], i): CourseLadderStep => {
    const before = i > 0 ? counts[i - 1][1] : 0
    return { key, count, rateFromPrevious: before > 0 && count <= before ? count / before : null }
  })
  return {
    course,
    name,
    steps,
    refunds: input.sales.refunds,
    enough: input.viewers >= ENOUGH_VIEWERS,
    worst: input.viewers >= ENOUGH_VIEWERS ? worstStep(steps) : null,
    places: input.places.filter((row) => row.people > 0).sort((a, b) => b.people - a.people),
    sources: input.sources.filter((row) => row.visitors > 0).sort((a, b) => b.visitors - a.visitors),
  }
}

// The step that keeps the smallest share of the one before. One reader who did not buy is not a
// pattern: the step before needs a few people.
function worstStep(steps: CourseLadderStep[]): CourseLadderStepKey | null {
  let worst: CourseLadderStep | null = null
  for (const [i, step] of steps.entries()) {
    const { rateFromPrevious: rate } = step
    if (rate === null || rate >= 1 || steps[i - 1].count < SMALLEST_GROUP) continue
    if (rate < (worst?.rateFromPrevious ?? 1)) worst = step
  }
  return worst?.key ?? null
}
