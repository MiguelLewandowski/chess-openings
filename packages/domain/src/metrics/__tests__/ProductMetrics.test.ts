import { describe, it, expect } from 'vitest'
import { computeProductMetrics, metricsLookback, type MetricsInput } from '../ProductMetrics'

// Noon in Brasília (15:00 UTC) of a given day, so every date lands on the day it names.
const d = (day: string) => new Date(`${day}T15:00:00Z`)

// A 30-day window ending on Tuesday 2026-12-15: it starts on 2026-11-16.
//   A: guest on 12-01, finishes lesson 1, signs up on 12-02, back on 12-02 and 12-09. The whole funnel.
//   B: guest on 12-03, finishes lesson 1, practises a card on 12-04, never signs up, then disappears.
//   C: signs up straight away on 12-05, opens lesson 1 and never finishes it.
//   D: guest on 12-10 who did nothing.
//   E: the admin. Everything E does stays out.
//   F: an older account (October) still studying: counts in the daily numbers, not in the funnel.
function fixture(): MetricsInput {
  return {
    now: new Date('2026-12-15T15:00:00Z'),
    days: 30,
    visitsByDay: [
      { day: '2026-11-01', visitors: 100 },
      { day: '2026-12-01', visitors: 10 },
      { day: '2026-12-03', visitors: 5 },
    ],
    accounts: [
      { id: 'A', email: 'visitante-a@visitante.invalid', role: 'STUDENT', createdAt: d('2026-12-01'), registeredAt: null },
      { id: 'B', email: 'visitante-b@visitante.invalid', role: 'STUDENT', createdAt: d('2026-12-03'), registeredAt: null },
      { id: 'C', email: 'c@gmail.com', role: 'STUDENT', createdAt: d('2026-12-05'), registeredAt: null },
      { id: 'D', email: 'visitante-d@visitante.invalid', role: 'STUDENT', createdAt: d('2026-12-10'), registeredAt: null },
      { id: 'E', email: 'dono@gmail.com', role: 'ADMIN', createdAt: d('2026-12-05'), registeredAt: null },
      { id: 'F', email: 'f@gmail.com', role: 'STUDENT', createdAt: d('2026-10-01'), registeredAt: null },
    ].map((account) =>
      // A signed up later: the e-mail is real by now and the sign-up has its own date.
      account.id === 'A' ? { ...account, email: 'a@gmail.com', registeredAt: d('2026-12-02') } : account,
    ),
    lessons: [
      { id: 'l1', title: 'Lição 1', order: 1, course: 'Italiana' },
      { id: 'l2', title: 'Lição 2', order: 2, course: 'Italiana' },
    ],
    lessonStarts: [
      { userId: 'A', lessonId: 'l1', at: d('2026-12-01') },
      { userId: 'B', lessonId: 'l1', at: d('2026-12-03') },
      { userId: 'C', lessonId: 'l1', at: d('2026-12-05') },
      { userId: 'E', lessonId: 'l1', at: d('2026-12-05') },
      { userId: 'F', lessonId: 'l2', at: d('2026-12-10') },
    ],
    practices: [
      { userId: 'A', exerciseId: 'e1', lessonId: 'l1', main: true, at: d('2026-12-01') },
      { userId: 'A', exerciseId: 'e1', lessonId: 'l1', main: true, at: d('2026-12-02') },
      { userId: 'A', exerciseId: 'e1', lessonId: 'l1', main: true, at: d('2026-12-09') },
      { userId: 'B', exerciseId: 'e1', lessonId: 'l1', main: true, at: d('2026-12-03') },
      { userId: 'B', exerciseId: 'c1', lessonId: 'l1', main: false, at: d('2026-12-04') },
      { userId: 'E', exerciseId: 'e1', lessonId: 'l1', main: true, at: d('2026-12-05') },
      { userId: 'F', exerciseId: 'e2', lessonId: 'l2', main: true, at: d('2026-12-10') },
      { userId: 'F', exerciseId: 'e2', lessonId: 'l2', main: true, at: d('2026-12-11') },
    ],
    progress: [
      { userId: 'A', exerciseId: 'e1', lessonId: 'l1', main: true, updatedAt: d('2026-12-09') },
      { userId: 'B', exerciseId: 'e1', lessonId: 'l1', main: true, updatedAt: d('2026-12-03') },
      { userId: 'B', exerciseId: 'c1', lessonId: 'l1', main: false, updatedAt: d('2026-12-04') },
      { userId: 'E', exerciseId: 'e1', lessonId: 'l1', main: true, updatedAt: d('2026-12-05') },
      { userId: 'F', exerciseId: 'e2', lessonId: 'l2', main: true, updatedAt: d('2026-12-11') },
      // From before practices were logged: the progress row is the only trace of when it was done.
      { userId: 'F', exerciseId: 'e1', lessonId: 'l1', main: true, updatedAt: d('2026-11-20') },
    ],
  }
}

describe('computeProductMetrics', () => {
  it('names the window: the last N Brasília days, today included', () => {
    const metrics = computeProductMetrics(fixture())
    expect(metrics).toMatchObject({ days: 30, from: '2026-11-16', to: '2026-12-15' })
    expect(metrics.daily).toHaveLength(30)
    expect(metrics.daily[0].day).toBe('2026-11-16')
    expect(metrics.daily[29].day).toBe('2026-12-15')
  })

  it('builds the funnel of the accounts created in the window, each step inside the previous one', () => {
    const { funnel } = computeProductMetrics(fixture())
    expect(funnel.map((step) => [step.key, step.count])).toEqual([
      ['visitors', 15],
      ['startedLesson', 3], // A, B, C
      ['completedLesson', 2], // A, B
      ['returnedDay1', 2], // A on 12-02, and B on 12-04 without ever signing up
      ['returnedWeek1', 1], // A, on 12-09 (day 8)
    ])
    expect(funnel[1].rateFromPrevious).toBeCloseTo(0.2)
    expect(funnel[2].rateFromPrevious).toBeCloseTo(2 / 3)
    expect(funnel[4].rateFromPrevious).toBeCloseTo(0.5)
  })

  it('counts who signed up apart from the funnel, with or without a finished lesson', () => {
    // A signed up after a lesson, C without finishing one; B and D stayed guests.
    expect(computeProductMetrics(fixture()).registration).toEqual({ accounts: 4, registered: 2 })
  })

  it('counts demonstrations and diagnoses by day, and the sources with the most first', () => {
    const { totals, sources } = computeProductMetrics({
      ...fixture(),
      demosByDay: [{ day: '2026-11-01', visitors: 9 }, { day: '2026-12-01', visitors: 4 }],
      diagnosesByDay: [{ day: '2026-12-03', visitors: 2 }],
      sources: [{ source: 'search', visitors: 3 }, { source: 'youtube', visitors: 8 }],
    })
    expect(totals).toMatchObject({ visitors: 15, demosDone: 4, diagnoses: 2 })
    expect(sources.map((row) => row.source)).toEqual(['youtube', 'search'])
  })

  it('compares the visits only with the accounts created since visits are counted', () => {
    const input = { ...fixture(), trackingSince: { visits: '2026-12-03', lessonStarts: null, signups: null }, visitsByDay: [{ day: '2026-12-03', visitors: 8 }] }
    const [, started] = computeProductMetrics(input).funnel
    expect(started.count).toBe(3) // A, B, C
    expect(started.rateFromPrevious).toBeCloseTo(0.25) // B and C, of 8
  })

  it('has no conversion rate when more accounts than visits were counted: it is no share of them', () => {
    const input = { ...fixture(), visitsByDay: [{ day: '2026-12-03', visitors: 2 }] }
    const [, started, completed] = computeProductMetrics(input).funnel
    expect(started).toMatchObject({ count: 3, rateFromPrevious: null })
    expect(completed.rateFromPrevious).toBeCloseTo(2 / 3)
  })

  it('has no conversion rate when the previous step is zero', () => {
    const input = { ...fixture(), visitsByDay: [] }
    expect(computeProductMetrics(input).funnel[1].rateFromPrevious).toBeNull()
  })

  it('counts the daily numbers of everyone but the internal accounts', () => {
    const { totals, daily } = computeProductMetrics(fixture())
    expect(totals).toEqual({
      visitors: 15,
      demosDone: 0,
      diagnoses: 0,
      guestAccounts: 3, // A, B, D (A started as a guest)
      signups: 2, // A on 12-02, C on 12-05
      lessonsCompleted: 4, // A and B lesson 1, F lesson 1 (on 11-20, from progress) and lesson 2
      reviews: 3, // A twice, F once; B's first go at a card is not a review
    })
    const day = (key: string) => daily.find((row) => row.day === key)
    expect(day('2026-12-02')).toMatchObject({ signups: 1, reviews: 1, lessonsCompleted: 0 })
    expect(day('2026-11-20')).toMatchObject({ lessonsCompleted: 1 })
  })

  it('ranks the courses by how many people studied them in the window', () => {
    expect(computeProductMetrics(fixture()).courses).toEqual([{ course: 'Italiana', learners: 4, practices: 7 }])
  })

  it('shows where people stop: started but not finished, and the last lesson of who disappeared', () => {
    const { dropOff } = computeProductMetrics(fixture())
    expect(dropOff).toEqual([
      { lessonId: 'l1', lessonTitle: 'Lição 1', course: 'Italiana', order: 1, started: 4, completed: 3, stopped: 1, leftAfter: 2 },
      { lessonId: 'l2', lessonTitle: 'Lição 2', course: 'Italiana', order: 2, started: 1, completed: 1, stopped: 0, leftAfter: 0 },
    ])
  })

  it('counts who only solved a puzzle as back, and not as someone who started a lesson', () => {
    // D did nothing on a lesson; H is new on 12-01 and solves puzzles then and a week later.
    const input = fixture()
    input.accounts.push({ id: 'H', email: 'h@gmail.com', role: 'STUDENT', createdAt: d('2026-12-01'), registeredAt: null })
    input.otherActivity = [
      { userId: 'H', at: d('2026-12-01') },
      { userId: 'H', at: d('2026-12-08') },
      { userId: 'E', at: d('2026-12-14') },
    ]
    const plain = computeProductMetrics(fixture())
    const metrics = computeProductMetrics(input)

    const week = metrics.retention.find((cohort) => cohort.weekStart === '2026-11-30')
    expect(week).toMatchObject({ size: 4, weeks: [{ returned: 2, eligible: 2 }, null, null, null] })
    expect(metrics.funnel.find((step) => step.key === 'startedLesson')).toEqual(plain.funnel.find((step) => step.key === 'startedLesson'))
    expect(metrics.courses).toEqual(plain.courses)
  })

  it('does not take someone who moved on to puzzles for gone', () => {
    const input = fixture()
    input.otherActivity = [{ userId: 'B', at: d('2026-12-14') }]
    const { dropOff } = computeProductMetrics(input)
    expect(dropOff.find((row) => row.lessonId === 'l1')).toMatchObject({ started: 4, leftAfter: 1 })
  })

  it('builds weekly cohorts and leaves empty the weeks that have not ended for anyone yet', () => {
    const { retention } = computeProductMetrics(fixture())
    expect(retention.map((cohort) => cohort.weekStart)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'])
    const week = retention.find((cohort) => cohort.weekStart === '2026-11-30')
    // A, B and C. Only A's week 1 is over (12-08..12-14), and A was back on 12-09.
    expect(week).toEqual({ weekStart: '2026-11-30', size: 3, weeks: [{ returned: 1, eligible: 1 }, null, null, null] })
    expect(retention.find((cohort) => cohort.weekStart === '2026-12-07')).toEqual({ weekStart: '2026-12-07', size: 1, weeks: [null, null, null, null] })
  })

  it('knows what was practised before the loaded range: a review there, not a new completion', () => {
    // G finished lesson 2 in September (before the range) and reviews it on 12-12.
    const input = fixture()
    input.accounts.push({ id: 'G', email: 'g@gmail.com', role: 'STUDENT', createdAt: d('2026-09-01'), registeredAt: null })
    input.practices.push({ userId: 'G', exerciseId: 'e2', lessonId: 'l2', main: true, at: d('2026-12-12') })
    input.progress.push({ userId: 'G', exerciseId: 'e2', lessonId: 'l2', main: true, updatedAt: d('2026-12-12') })
    input.practicedBefore = [{ userId: 'G', exerciseId: 'e2', lessonId: 'l2', main: true }]

    const metrics = computeProductMetrics(input)
    expect(metrics.totals.reviews).toBe(4)
    expect(metrics.totals.lessonsCompleted).toBe(4)
    expect(metrics.dropOff.find((row) => row.lessonId === 'l2')).toMatchObject({ started: 2, completed: 2, stopped: 0 })
  })

  it('loads from the earliest day any number needs: the window or the oldest weekly cohort', () => {
    // 30 days from 2026-12-15 start on 11-16; 5 cohorts start on Monday 11-16 too. Midnight in Brasília.
    expect(metricsLookback(new Date('2026-12-15T15:00:00Z'), 30).toISOString()).toBe('2026-11-16T03:00:00.000Z')
    // 7 days start on 12-09, but the 4 cohorts go back to Monday 11-23.
    expect(metricsLookback(new Date('2026-12-15T15:00:00Z'), 7).toISOString()).toBe('2026-11-23T03:00:00.000Z')
  })

  it('leaves out the addresses listed as tests', () => {
    const metrics = computeProductMetrics({ ...fixture(), excludedEmails: ['a@gmail.com'] })
    expect(metrics.funnel[1].count).toBe(2)
    expect(metrics.totals.reviews).toBe(1)
  })
})
