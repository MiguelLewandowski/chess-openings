// The owner's numbers (/admin/numeros). Days are Brasília calendar days, YYYY-MM-DD.

import type { BuyPlace, VisitSource } from '../metrics/ProductEvent'

export const METRICS_PERIODS = [7, 30, 90] as const
export type MetricsPeriod = (typeof METRICS_PERIODS)[number]

export type FunnelStepKey = 'visitors' | 'startedLesson' | 'completedLesson' | 'returnedDay1' | 'returnedWeek1'

export interface FunnelStep {
  key: FunnelStepKey
  count: number
  // The share of the previous step; null on the first one, when the previous one is zero, or when
  // more accounts than visits were counted. Against the visits, only the accounts created since
  // they are counted.
  rateFromPrevious: number | null
}

export interface DailyMetrics {
  day: string
  visitors: number
  // Visitors who played the landing's lesson to its end, and who got a diagnosis.
  demosDone: number
  diagnoses: number
  guestAccounts: number
  signups: number
  lessonsCompleted: number
  reviews: number
}

export type MetricsTotals = Omit<DailyMetrics, 'day'>

// One cell per week after the cohort's week: of the people whose week N is already over
// (`eligible`), how many came back in it. null while it is over for nobody.
export interface RetentionCell {
  returned: number
  eligible: number
}

export interface RetentionCohort {
  weekStart: string
  size: number
  weeks: (RetentionCell | null)[]
}

export interface CourseUsage {
  course: string
  learners: number
  practices: number
}

export interface LessonDropOff {
  lessonId: string
  lessonTitle: string
  course: string
  order: number
  started: number
  completed: number
  // started − completed
  stopped: number
  // People gone for 7+ days whose last activity was in this lesson.
  leftAfter: number
}

// The way of one course on sale, from its page to the first paid lesson.
export type CourseLadderStepKey = 'viewed' | 'started' | 'finishedFree' | 'touchedBuy' | 'bought' | 'redeemed' | 'playedPaid'

export interface CourseLadderStep {
  key: CourseLadderStepKey
  count: number
  // null on the first step, after an empty one, or when more people got here than to the one before.
  rateFromPrevious: number | null
}

export interface CourseLadder {
  course: string
  name: string
  steps: CourseLadderStep[]
  // Of the purchases, the ones refunded since.
  refunds: number
  // Whether enough people saw the page to say where the course loses them, and where that is.
  enough: boolean
  worst: CourseLadderStepKey | null
  places: { place: BuyPlace; people: number }[]
  sources: { source: VisitSource; visitors: number }[]
}

export interface ProductMetrics {
  days: number
  from: string
  to: string
  funnel: FunnelStep[]
  // Apart from the funnel: people sign up before, after or without finishing a lesson, and a guest
  // comes back without it. Of the accounts created in the period, how many have an e-mail.
  registration: { accounts: number; registered: number }
  // Visitors by where they came from, the most first; visits recorded before this existed are out.
  sources: { source: VisitSource; visitors: number }[]
  daily: DailyMetrics[]
  totals: MetricsTotals
  retention: RetentionCohort[]
  courses: CourseUsage[]
  dropOff: LessonDropOff[]
  // First day each new event was recorded: before it, that number cannot exist.
  trackingSince: { visits: string | null; lessonStarts: string | null; signups: string | null }
}
