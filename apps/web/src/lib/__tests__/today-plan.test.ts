import { describe, it, expect } from 'vitest'
import type { ContinueLesson, OpeningProgress } from '@chess-openings/domain'
import type { DueReview } from '@/lib/api-client'
import { buildTodayPlan, hardestReview, notebooksInProgress, reviewMinutes, reviewsByCourse, tallyGroups, type PlanInput } from '../today-plan'

const now = new Date(2026, 11, 14, 10, 0)
const iso = (day: number, hour = 12) => new Date(2026, 11, day, hour).toISOString()

function review(id: string, slug: string, name: string, overrides: Partial<{ nextReview: string; easinessFactor: number }> = {}): DueReview {
  return {
    nextReview: overrides.nextReview ?? iso(13),
    easinessFactor: overrides.easinessFactor ?? 2.5,
    exercise: {
      id,
      title: `Exercise ${id}`,
      cardKind: null,
      studentMoves: 6,
      lesson: { id: `lesson-${id}`, title: `Lesson ${id}`, order: 1, opening: { name, slug, language: 'pt' } },
    },
  }
}

const lesson: ContinueLesson = {
  lessonId: 'l5',
  lessonTitle: 'O golpe 7.b4',
  openingName: 'Caro-Kann',
  openingSlug: 'caro-kann',
  openingLanguage: 'pt',
  fen: '8/8/8/8/8/8/8/8 w - - 0 1',
  hasProgress: false,
  remainingLessons: 11,
}

function input(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    streak: 3,
    lastStudyDate: iso(13),
    scheduledReviews: 12,
    styleArchetype: 'attacker',
    continueLesson: lesson,
    due: [],
    now,
    ...overrides,
  }
}

function opening(slug: string, completed: number, total: number, isTutorial = false): OpeningProgress {
  return { id: slug, name: slug, slug, styleTags: [], firstMoves: '', language: 'pt', isTutorial, completedLessons: completed, totalLessons: total, lastStudiedAt: null }
}

describe('reviewMinutes', () => {
  it('should never promise less than one minute', () => {
    expect(reviewMinutes(1)).toBe(1)
  })

  it('should round up at 45 seconds per review', () => {
    expect(reviewMinutes(7)).toBe(6)
    expect(reviewMinutes(4)).toBe(3)
  })

  it('should be zero with nothing to review', () => {
    expect(reviewMinutes(0)).toBe(0)
  })
})

describe('reviewsByCourse', () => {
  it('should count the reviews of each course, the biggest first', () => {
    const due = [review('a', 'bispo', 'Abertura do Bispo'), review('b', 'caro', 'Caro-Kann'), review('c', 'caro', 'Caro-Kann')]
    expect(reviewsByCourse(due).map(({ slug, count }) => [slug, count])).toEqual([
      ['caro', 2],
      ['bispo', 1],
    ])
  })

  it('should break a tie by name, so the order does not move between visits', () => {
    const due = [review('a', 'zeta', 'Zeta'), review('b', 'alfa', 'Alfa')]
    expect(reviewsByCourse(due).map((c) => c.slug)).toEqual(['alfa', 'zeta'])
  })
})

describe('buildTodayPlan', () => {
  it('should put the reviews first, as the main action, when some are due', () => {
    const plan = buildTodayPlan(input({ due: [review('a', 'caro', 'Caro-Kann'), review('b', 'caro', 'Caro-Kann')] }))
    expect(plan.stage).toBe('reviews')
    expect(plan.items.map((i) => i.kind)).toEqual(['review', 'lesson'])
    const first = plan.items[0]
    expect(first.kind === 'review' && first.href).toBe('/lessons/lesson-a?exercise=a')
    expect(first.kind === 'review' && first.minutes).toBe(2)
  })

  it('should cap a big backlog at the daily session, priced at the session size', () => {
    const due = Array.from({ length: 176 }, (_, i) => review(`r${i}`, i < 100 ? 'caro' : 'bispo', i < 100 ? 'Caro-Kann' : 'Abertura do Bispo'))
    const first = buildTodayPlan(input({ due })).items[0]
    expect(first.kind).toBe('review')
    if (first.kind !== 'review') return
    expect([first.count, first.total, first.later, first.minutes]).toEqual([20, 176, 156, 15])
    // The session starts with the most overdue line (the API sends them oldest first).
    expect(first.href).toBe('/lessons/lesson-r0?exercise=r0')
    expect(first.courses.map(({ slug, count }) => [slug, count])).toEqual([['caro', 20]])
  })

  it('should count down what was already reviewed today', () => {
    const due = Array.from({ length: 50 }, (_, i) => review(`r${i}`, 'caro', 'Caro-Kann'))
    const first = buildTodayPlan(input({ due, reviewedToday: 8 })).items[0]
    expect(first.kind === 'review' && [first.count, first.total]).toEqual([12, 50])
  })

  it('should strike the day\'s reviews once the session is done, saying how many wait for later', () => {
    const due = Array.from({ length: 30 }, (_, i) => review(`r${i}`, 'caro', 'Caro-Kann'))
    const plan = buildTodayPlan(input({ due, reviewedToday: 20 }))
    expect(plan.stage).toBe('lesson')
    expect(plan.items.map((i) => i.kind)).toEqual(['lesson', 'reviews-done'])
    expect(plan.items.find((i) => i.kind === 'reviews-done')).toEqual({ kind: 'reviews-done', later: 30, done: true })
  })

  it('should make the next lesson the main action when the reviews are done, and strike the reviews', () => {
    const plan = buildTodayPlan(input())
    expect(plan.stage).toBe('lesson')
    expect(plan.items.map((i) => [i.kind, i.done])).toEqual([
      ['lesson', false],
      ['reviews-done', true],
    ])
    expect(plan.items[1]).toEqual({ kind: 'reviews-done', later: 0, done: true })
  })

  it('should not claim the reviews are done when none was ever scheduled', () => {
    const plan = buildTodayPlan(input({ scheduledReviews: 0 }))
    expect(plan.items.map((i) => i.kind)).toEqual(['lesson'])
  })

  it('should strike "the day counts" at the end once the student studied today', () => {
    const plan = buildTodayPlan(input({ lastStudyDate: iso(14, 8) }))
    expect(plan.items.at(-1)).toEqual({ kind: 'studied-today', done: true })
  })

  it('should invite a new student to open the first book, then the quiz and the diagnosis', () => {
    const plan = buildTodayPlan(input({ streak: 0, lastStudyDate: null, scheduledReviews: 0, styleArchetype: null, continueLesson: { ...lesson, lessonTitle: 'O peão' } }))
    expect(plan.stage).toBe('first-visit')
    expect(plan.items.map((i) => i.kind)).toEqual(['lesson', 'quiz', 'diagnosis'])
  })

  it('should leave the quiz out for a new student who already took it', () => {
    const plan = buildTodayPlan(input({ streak: 0, lastStudyDate: null, scheduledReviews: 0 }))
    expect(plan.items.map((i) => i.kind)).toEqual(['lesson', 'diagnosis'])
  })

  it('should fall back to the library when there is no lesson to suggest', () => {
    const plan = buildTodayPlan(input({ continueLesson: null }))
    expect(plan.stage).toBe('free')
    expect(plan.items[0]).toEqual({ kind: 'library', href: '/openings', done: false })
  })

  it('should keep the pending items before the struck ones', () => {
    const plan = buildTodayPlan(input({ lastStudyDate: iso(14, 8), due: [review('a', 'caro', 'Caro-Kann')] }))
    const firstDone = plan.items.findIndex((i) => i.done)
    expect(plan.items.slice(firstDone).every((i) => i.done)).toBe(true)
  })
})

describe('hardestReview', () => {
  it('should pick the due review with the lowest easiness factor', () => {
    const due = [review('a', 'x', 'X', { easinessFactor: 2.2 }), review('b', 'x', 'X', { easinessFactor: 1.7 })]
    expect(hardestReview(due)?.exercise.id).toBe('b')
  })

  it('should ignore reviews never missed (easiness still at the start)', () => {
    expect(hardestReview([review('a', 'x', 'X', { easinessFactor: 2.5 })])).toBeNull()
  })

  it('should break a tie by the most overdue', () => {
    const due = [
      review('a', 'x', 'X', { easinessFactor: 2.0, nextReview: iso(12) }),
      review('b', 'x', 'X', { easinessFactor: 2.0, nextReview: iso(9) }),
    ]
    expect(hardestReview(due)?.exercise.id).toBe('b')
  })

  it('should be null without reviews', () => {
    expect(hardestReview([])).toBeNull()
  })
})

describe('tallyGroups', () => {
  it('should bundle the days in fives, like marks on paper', () => {
    expect(tallyGroups(13)).toEqual({ groups: [5, 5, 3], hidden: 0 })
  })

  it('should draw nothing for no days', () => {
    expect(tallyGroups(0)).toEqual({ groups: [], hidden: 0 })
  })

  it('should stop drawing at the limit and count the rest', () => {
    expect(tallyGroups(47, 30)).toEqual({ groups: [5, 5, 5, 5, 5, 5], hidden: 17 })
  })
})

describe('notebooksInProgress', () => {
  it('should list only the courses already started, plus the one of the next lesson', () => {
    const list = notebooksInProgress([opening('a', 0, 10), opening('b', 3, 10), opening('caro-kann', 0, 15)], 'caro-kann')
    expect(list.map((o) => o.slug)).toEqual(['caro-kann', 'b'])
  })

  it('should put the next lesson course first and the finished ones last', () => {
    const list = notebooksInProgress([opening('done', 10, 10, true), opening('half', 5, 10), opening('little', 1, 10), opening('next', 2, 10)], 'next')
    expect(list.map((o) => o.slug)).toEqual(['next', 'half', 'little', 'done'])
  })

  it('should be empty for a student who has not started', () => {
    expect(notebooksInProgress([opening('a', 0, 10)], null)).toEqual([])
  })
})
