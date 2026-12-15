// The owner's numbers (/admin/numeros). Days are Brasília calendar days, YYYY-MM-DD.

export const METRICS_PERIODS = [7, 30, 90] as const
export type MetricsPeriod = (typeof METRICS_PERIODS)[number]

export type FunnelStepKey = 'visitors' | 'startedLesson' | 'completedLesson' | 'registered' | 'returnedDay1' | 'returnedWeek1'

export interface FunnelStep {
  key: FunnelStepKey
  count: number
  // count / previous step's count; null on the first step or when the previous one is zero.
  rateFromPrevious: number | null
}

export interface DailyMetrics {
  day: string
  visitors: number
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

export interface ProductMetrics {
  days: number
  from: string
  to: string
  funnel: FunnelStep[]
  daily: DailyMetrics[]
  totals: MetricsTotals
  retention: RetentionCohort[]
  courses: CourseUsage[]
  dropOff: LessonDropOff[]
  // First day each new event was recorded: before it, that number cannot exist.
  trackingSince: { visits: string | null; lessonStarts: string | null; signups: string | null }
}
