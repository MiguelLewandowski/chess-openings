import { isGuestEmail } from '../entities/GuestAccount'
import type {
  CourseUsage,
  DailyMetrics,
  FunnelStep,
  FunnelStepKey,
  LessonDropOff,
  ProductMetrics,
  RetentionCohort,
} from '../read-models/metrics.read-model'
import { addDays, daysBetween, isInternalAccount, metricsDay, weekStart, type VisitSource } from './ProductEvent'

export interface MetricsAccount {
  id: string
  email: string
  role: string
  createdAt: Date
  // From the sign-up event; null for accounts older than it (then the creation date stands in).
  registeredAt: Date | null
}

export interface MetricsLesson {
  id: string
  title: string
  order: number
  course: string
}

// One completed practice (PracticeSubmission). `main` = the lesson's theory or main practice,
// the one that completes the lesson; cards are not main.
export interface MetricsPractice {
  userId: string
  exerciseId: string
  lessonId: string
  main: boolean
  at: Date
}

// A progress row: the only trace of practices from before they were logged one by one.
export interface MetricsProgress {
  userId: string
  exerciseId: string
  lessonId: string
  main: boolean
  updatedAt: Date
}

// An exercise the person had already practised before the loaded range (see metricsLookback):
// a practice of it inside the range is a review, and its lesson is not a new completion.
export interface MetricsPriorPractice {
  userId: string
  exerciseId: string
  lessonId: string
  main: boolean
}

export interface MetricsInput {
  now: Date
  days: number
  visitsByDay: { day: string; visitors: number }[]
  demosByDay?: { day: string; visitors: number }[]
  diagnosesByDay?: { day: string; visitors: number }[]
  // Of the window's days only.
  sources?: { source: VisitSource; visitors: number }[]
  accounts: MetricsAccount[]
  lessons: MetricsLesson[]
  lessonStarts: { userId: string; lessonId: string; at: Date }[]
  practices: MetricsPractice[]
  progress: MetricsProgress[]
  practicedBefore?: MetricsPriorPractice[]
  // Days with any other study (puzzle, game, coordinates, safety, own mistake), one row a day.
  // Only for who came back: a puzzle is not a lesson started.
  otherActivity?: { userId: string; at: Date }[]
  excludedEmails?: readonly string[]
  trackingSince?: ProductMetrics['trackingSince']
}

// A signed-up account whose sign-up came more than a minute after its creation began as a guest.
const GUEST_FIRST_MS = 60_000
// Gone = no activity for this many days.
const GONE_AFTER_DAYS = 7
const TOP_COURSES = 8
const TOP_DROP_OFF = 10
const BRASILIA_MIDNIGHT_UTC_HOURS = 3

function windowStart(now: Date, days: number): string {
  return addDays(metricsDay(now), -(days - 1))
}

function cohortWeeks(days: number): number {
  return Math.min(12, Math.max(4, Math.ceil(days / 7)))
}

// The first moment any number of the page needs: the start of the window or of the oldest
// weekly cohort, whichever is earlier (Brasília midnight). Practices and lesson starts are read
// from here on; what came before is summarised in `practicedBefore`.
export function metricsLookback(now: Date, days: number): Date {
  const today = metricsDay(now)
  const oldestCohort = addDays(weekStart(today), -7 * (cohortWeeks(days) - 1))
  const from = windowStart(now, days)
  const first = oldestCohort < from ? oldestCohort : from
  return new Date(`${first}T${String(BRASILIA_MIDNIGHT_UTC_HOURS).padStart(2, '0')}:00:00Z`)
}

interface Activity {
  day: string
  at: number
  lessonId: string
}

export function computeProductMetrics(input: MetricsInput): ProductMetrics {
  const today = metricsDay(input.now)
  const from = windowStart(input.now, input.days)
  const inWindow = (day: string) => day >= from && day <= today

  const accounts = input.accounts.filter((account) => !isInternalAccount(account, input.excludedEmails))
  const counted = new Set(accounts.map((account) => account.id))
  const lessonStarts = input.lessonStarts.filter((row) => counted.has(row.userId))
  const practices = input.practices.filter((row) => counted.has(row.userId))
  const progress = input.progress.filter((row) => counted.has(row.userId))
  const practicedBefore = (input.practicedBefore ?? []).filter((row) => counted.has(row.userId))
  const lessons = new Map(input.lessons.map((lesson) => [lesson.id, lesson]))

  // Every trace of studying, per person.
  const activity = new Map<string, Activity[]>()
  const addActivity = (userId: string, at: Date, lessonId: string) => {
    const list = activity.get(userId) ?? []
    list.push({ day: metricsDay(at), at: at.getTime(), lessonId })
    activity.set(userId, list)
  }
  for (const row of lessonStarts) addActivity(row.userId, row.at, row.lessonId)
  for (const row of practices) addActivity(row.userId, row.at, row.lessonId)
  for (const row of progress) addActivity(row.userId, row.updatedAt, row.lessonId)

  // Every day of any kind of study, per person: what "came back" and "gone" look at.
  const activeDays = new Map<string, Set<string>>()
  const addDay = (userId: string, day: string) => activeDays.set(userId, (activeDays.get(userId) ?? new Set()).add(day))
  for (const [userId, list] of activity) for (const a of list) addDay(userId, a.day)
  for (const row of input.otherActivity ?? []) if (counted.has(row.userId)) addDay(row.userId, metricsDay(row.at))

  // When each person first completed each lesson: the first main practice, or, for lessons
  // done before practices were logged, the progress row's date.
  // A lesson already completed before the loaded range is completed, with no date in it.
  const completions = new Map<string, { userId: string; lessonId: string; at: number }>()
  const doneBefore = new Set(practicedBefore.filter((row) => row.main).map((row) => `${row.userId}|${row.lessonId}`))
  for (const key of doneBefore) {
    const [userId, lessonId] = key.split('|')
    completions.set(key, { userId, lessonId, at: Number.NEGATIVE_INFINITY })
  }
  const complete = (userId: string, lessonId: string, at: Date, override: boolean) => {
    const key = `${userId}|${lessonId}`
    const known = completions.get(key)
    if (doneBefore.has(key)) return
    if (!known || (override && at.getTime() < known.at)) completions.set(key, { userId, lessonId, at: at.getTime() })
  }
  for (const row of practices) if (row.main) complete(row.userId, row.lessonId, row.at, true)
  const loggedLessons = new Set(
    [...practices, ...practicedBefore].filter((row) => row.main).map((row) => `${row.userId}|${row.lessonId}`),
  )
  for (const row of progress) {
    if (row.main && !loggedLessons.has(`${row.userId}|${row.lessonId}`)) complete(row.userId, row.lessonId, row.updatedAt, true)
  }
  const completedBy = new Set([...completions.values()].map((c) => c.userId))

  const registered = (account: MetricsAccount) => !isGuestEmail(account.email)
  const registeredDay = (account: MetricsAccount) => metricsDay(account.registeredAt ?? account.createdAt)
  const beganAsGuest = (account: MetricsAccount) =>
    !registered(account) || (account.registeredAt !== null && account.registeredAt.getTime() - account.createdAt.getTime() > GUEST_FIRST_MS)
  const activeOnOffset = (account: MetricsAccount, first: number, last: number) => {
    const start = metricsDay(account.createdAt)
    return [...(activeDays.get(account.id) ?? [])].some((day) => {
      const offset = daysBetween(start, day)
      return offset >= first && offset <= last
    })
  }

  // --- Funnel: the accounts created in the window, each step inside the previous one.
  const cohort = accounts.filter((account) => inWindow(metricsDay(account.createdAt)))
  const visitors = input.visitsByDay.filter((row) => inWindow(row.day)).reduce((sum, row) => sum + row.visitors, 0)
  const visitsSince = input.trackingSince?.visits ?? ''
  const conditions: [FunnelStepKey, (account: MetricsAccount) => boolean][] = [
    ['startedLesson', (account) => activity.has(account.id)],
    ['completedLesson', (account) => completedBy.has(account.id)],
    ['returnedDay1', (account) => activeOnOffset(account, 1, 1)],
    ['returnedWeek1', (account) => activeOnOffset(account, 7, 13)],
  ]
  const funnel: FunnelStep[] = [{ key: 'visitors', count: visitors, rateFromPrevious: null }]
  let remaining = cohort
  for (const [key, passes] of conditions) {
    remaining = remaining.filter(passes)
    const previous = funnel[funnel.length - 1]
    // Only the first step after the visits can hold people the step before did not count.
    const counted = previous.key === 'visitors' ? remaining.filter((account) => metricsDay(account.createdAt) >= visitsSince).length : remaining.length
    funnel.push({ key, count: remaining.length, rateFromPrevious: previous.count > 0 && counted <= previous.count ? counted / previous.count : null })
  }

  // --- Daily numbers.
  const daily = new Map<string, DailyMetrics>()
  for (let i = 0; i < input.days; i++) {
    const day = addDays(from, i)
    daily.set(day, { day, visitors: 0, demosDone: 0, diagnoses: 0, guestAccounts: 0, signups: 0, lessonsCompleted: 0, reviews: 0 })
  }
  const bump = (day: string, field: keyof Omit<DailyMetrics, 'day'>) => {
    const row = daily.get(day)
    if (row) row[field] += 1
  }
  const addVisitors = (rows: { day: string; visitors: number }[], field: 'visitors' | 'demosDone' | 'diagnoses') => {
    for (const row of rows) {
      const target = daily.get(row.day)
      if (target) target[field] += row.visitors
    }
  }
  addVisitors(input.visitsByDay, 'visitors')
  addVisitors(input.demosByDay ?? [], 'demosDone')
  addVisitors(input.diagnosesByDay ?? [], 'diagnoses')
  for (const account of accounts) {
    if (beganAsGuest(account)) bump(metricsDay(account.createdAt), 'guestAccounts')
    if (registered(account)) bump(registeredDay(account), 'signups')
  }
  for (const completion of completions.values()) if (Number.isFinite(completion.at)) bump(metricsDay(new Date(completion.at)), 'lessonsCompleted')
  // A review is a practice of an exercise the person had already done before.
  const seen = new Set(practicedBefore.map((row) => `${row.userId}|${row.exerciseId}`))
  for (const row of [...practices].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const key = `${row.userId}|${row.exerciseId}`
    if (seen.has(key)) bump(metricsDay(row.at), 'reviews')
    seen.add(key)
  }
  const dailyRows = [...daily.values()]
  const totals = dailyRows.reduce(
    (sum, row) => ({
      visitors: sum.visitors + row.visitors,
      demosDone: sum.demosDone + row.demosDone,
      diagnoses: sum.diagnoses + row.diagnoses,
      guestAccounts: sum.guestAccounts + row.guestAccounts,
      signups: sum.signups + row.signups,
      lessonsCompleted: sum.lessonsCompleted + row.lessonsCompleted,
      reviews: sum.reviews + row.reviews,
    }),
    { visitors: 0, demosDone: 0, diagnoses: 0, guestAccounts: 0, signups: 0, lessonsCompleted: 0, reviews: 0 },
  )

  // --- Courses studied in the window.
  const courseUse = new Map<string, { learners: Set<string>; practices: number }>()
  const useOf = (lessonId: string) => {
    const lesson = lessons.get(lessonId)
    if (!lesson) return null
    const use = courseUse.get(lesson.course) ?? { learners: new Set<string>(), practices: 0 }
    courseUse.set(lesson.course, use)
    return use
  }
  for (const [userId, list] of activity) {
    for (const a of list) if (inWindow(a.day)) useOf(a.lessonId)?.learners.add(userId)
  }
  for (const row of practices) {
    const use = inWindow(metricsDay(row.at)) ? useOf(row.lessonId) : null
    if (use) use.practices += 1
  }
  const courses: CourseUsage[] = [...courseUse.entries()]
    .map(([course, use]) => ({ course, learners: use.learners.size, practices: use.practices }))
    .sort((a, b) => b.learners - a.learners || b.practices - a.practices || a.course.localeCompare(b.course))
    .slice(0, TOP_COURSES)

  // --- Where people stop.
  const startedLesson = new Map<string, Set<string>>()
  const lastActivity = new Map<string, Activity>()
  for (const [userId, list] of activity) {
    for (const a of list) {
      if (inWindow(a.day)) startedLesson.set(a.lessonId, (startedLesson.get(a.lessonId) ?? new Set()).add(userId))
      const last = lastActivity.get(userId)
      if (!last || a.at > last.at) lastActivity.set(userId, a)
    }
  }
  const leftAfter = new Map<string, number>()
  for (const [userId, last] of lastActivity) {
    const gone = [...(activeDays.get(userId) ?? [])].every((day) => daysBetween(day, today) >= GONE_AFTER_DAYS)
    if (inWindow(last.day) && gone) {
      leftAfter.set(last.lessonId, (leftAfter.get(last.lessonId) ?? 0) + 1)
    }
  }
  const dropOff: LessonDropOff[] = [...startedLesson.entries()]
    .flatMap(([lessonId, users]) => {
      const lesson = lessons.get(lessonId)
      if (!lesson) return []
      const completed = [...users].filter((userId) => completions.has(`${userId}|${lessonId}`)).length
      return [
        {
          lessonId,
          lessonTitle: lesson.title,
          course: lesson.course,
          order: lesson.order,
          started: users.size,
          completed,
          stopped: users.size - completed,
          leftAfter: leftAfter.get(lessonId) ?? 0,
        },
      ]
    })
    .sort((a, b) => b.stopped - a.stopped || b.leftAfter - a.leftAfter || b.started - a.started || a.order - b.order)
    .slice(0, TOP_DROP_OFF)

  // --- Weekly cohorts by the week the account was created; day 0 is the creation day.
  const weeks = cohortWeeks(input.days)
  const lastWeek = weekStart(today)
  const retention: RetentionCohort[] = []
  for (let w = weeks - 1; w >= 0; w--) {
    const start = addDays(lastWeek, -7 * w)
    const members = accounts.filter((account) => weekStart(metricsDay(account.createdAt)) === start)
    const cells = []
    for (let n = 1; n < weeks; n++) {
      // Week n of a person is over once its last day (day 7n+6) is before today.
      const eligible = members.filter((account) => daysBetween(metricsDay(account.createdAt), today) > 7 * n + 6)
      cells.push(
        eligible.length === 0
          ? null
          : { returned: eligible.filter((account) => activeOnOffset(account, 7 * n, 7 * n + 6)).length, eligible: eligible.length },
      )
    }
    retention.push({ weekStart: start, size: members.length, weeks: cells })
  }

  return {
    days: input.days,
    from,
    to: today,
    funnel,
    registration: { accounts: cohort.length, registered: cohort.filter(registered).length },
    sources: [...(input.sources ?? [])].sort((a, b) => b.visitors - a.visitors || a.source.localeCompare(b.source)),
    daily: dailyRows,
    totals,
    retention,
    courses,
    dropOff,
    trackingSince: input.trackingSince ?? { visits: null, lessonStarts: null, signups: null },
  }
}
