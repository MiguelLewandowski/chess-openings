import { describe, expect, it } from 'vitest'
import { courseLadder, coursesOnSale, type CourseLadderInput, type LadderOpening } from '../CourseLadder'

const opening = (over: Partial<LadderOpening> = {}): LadderOpening => ({
  slug: 'defesa-do-professor',
  name: 'Defesa do Professor',
  family: null,
  status: 'PUBLISHED',
  accessMode: 'PAID',
  freeLessonCount: 2,
  // Out of order on purpose.
  lessons: [{ id: 'l3', order: 3 }, { id: 'l1', order: 1 }, { id: 'l2', order: 2 }],
  ...over,
})
const offers = [{ course: 'defesa-do-professor', buyUrl: 'https://loja.example/curso' }]

describe('coursesOnSale', () => {
  it('finds the first lesson, the last free one and the first paid one', () => {
    expect(coursesOnSale([opening()], offers)).toEqual([
      { course: 'defesa-do-professor', name: 'Defesa do Professor', first: ['l1'], lastFree: ['l2'], firstPaid: ['l3'] },
    ])
  })

  it('leaves out who cannot be bought', () => {
    expect(coursesOnSale([opening()], [])).toEqual([])
    expect(coursesOnSale([opening()], [{ course: 'defesa-do-professor', buyUrl: null }])).toEqual([])
    expect(coursesOnSale([opening({ status: 'DRAFT' }), opening({ accessMode: 'FREE' })], offers)).toEqual([])
  })

  it('counts a course the house sells itself, without an address of the author', () => {
    expect(coursesOnSale([opening()], [], ['defesa-do-professor'])).toHaveLength(1)
    expect(coursesOnSale([opening({ accessMode: 'FREE' })], [], ['defesa-do-professor'])).toEqual([])
  })

  it('puts the paths of one course together', () => {
    const paths = [
      opening({ slug: 'bispo-tatico', family: 'bispo', name: 'Bispo', lessons: [{ id: 't1', order: 1 }, { id: 't2', order: 2 }], freeLessonCount: 1 }),
      opening({ slug: 'bispo-calmo', family: 'bispo', name: 'Bispo', lessons: [{ id: 'c1', order: 1 }, { id: 'c2', order: 2 }], freeLessonCount: 1 }),
    ]
    expect(coursesOnSale(paths, [{ course: 'bispo', buyUrl: 'https://loja.example/bispo' }])).toEqual([
      { course: 'bispo', name: 'Bispo', first: ['t1', 'c1'], lastFree: ['t1', 'c1'], firstPaid: ['t2', 'c2'] },
    ])
  })
})

describe('courseLadder', () => {
  const [course] = coursesOnSale([opening()], offers)
  const rows = (lessonId: string, ...ids: number[]) => ids.map((n) => ({ userId: `u${n}`, lessonId }))
  // 40 visitors; 10 people began, 8 got to the end of the free part; 2 touched Buy, 2 bought (one
  // gave it back), 2 opened the code, 1 played the first paid lesson.
  const input: CourseLadderInput = {
    accounts: [
      ...Array.from({ length: 10 }, (_, i) => ({ id: `u${i + 1}`, email: `aluno${i + 1}@escola.com.br`, role: 'STUDENT' })),
      { id: 'dono', email: 'dono@escola.com.br', role: 'ADMIN' },
      { id: 'teste', email: 'aluno@chess.dev', role: 'STUDENT' },
      { id: 'casa', email: 'socio@escola.com.br', role: 'STUDENT' },
    ],
    excludedEmails: ['socio@escola.com.br'],
    viewers: 40,
    buyers: 2,
    // u10's start was lost, but the lesson was played.
    starts: [...rows('l1', 1, 2, 3, 4, 5, 6, 7, 8, 9), ...['dono', 'teste', 'casa'].map((userId) => ({ userId, lessonId: 'l1' }))],
    practices: [...rows('l1', 1, 2, 10), ...rows('l2', 1, 2, 3, 4, 5, 6, 7, 8), ...rows('l3', 1, 9), { userId: 'dono', lessonId: 'l2' }, { userId: 'teste', lessonId: 'l3' }],
    sales: { sales: 2, refunds: 1, kept: 1 },
    redeemers: [{ userId: 'u1', inPeriod: true }, { userId: 'u2', inPeriod: true }, { userId: 'teste', inPeriod: true }],
    places: [{ place: 'curso', people: 1 }, { place: 'fim', people: 2 }, { place: 'licao', people: 0 }],
    sources: [{ source: 'search', visitors: 10 }, { source: 'youtube', visitors: 30 }],
  }

  it('counts the seven steps, without the accounts of the house', () => {
    const { steps, refunds, places, sources } = courseLadder(course, input)
    expect(steps).toEqual([
      { key: 'viewed', count: 40, rateFromPrevious: null },
      { key: 'started', count: 10, rateFromPrevious: 0.25 },
      { key: 'finishedFree', count: 8, rateFromPrevious: 0.8 },
      { key: 'touchedBuy', count: 2, rateFromPrevious: 0.25 },
      { key: 'bought', count: 2, rateFromPrevious: 1 },
      { key: 'redeemed', count: 2, rateFromPrevious: 1 },
      // u9 played it without a code (given by the house): not a buyer.
      { key: 'playedPaid', count: 1, rateFromPrevious: 0.5 },
    ])
    expect(refunds).toBe(1)
    expect(places).toEqual([{ place: 'fim', people: 2 }, { place: 'curso', people: 1 }])
    expect(sources.map((row) => row.source)).toEqual(['youtube', 'search'])
  })

  it('points at the step that loses the most, only with enough people', () => {
    expect(courseLadder(course, { ...input, buyers: 1 })).toMatchObject({ enough: true, worst: 'touchedBuy' })
    expect(courseLadder(course, { ...input, viewers: 19 })).toMatchObject({ enough: false, worst: null })
    // Nobody bought after two touched Buy: too few to say that is where people stop.
    expect(courseLadder(course, { ...input, sales: { sales: 0, refunds: 0, kept: 0 } }).worst).toBe('started')
  })

  it('counts who opened the code before the period only as a reader of the paid lesson', () => {
    const { steps } = courseLadder(course, { ...input, redeemers: [{ userId: 'u1', inPeriod: false }] })
    expect(steps.slice(-2).map((step) => step.count)).toEqual([0, 1])
  })

  it('has no share when more people reached a step than the one before', () => {
    expect(courseLadder(course, { ...input, viewers: 5 }).steps[1]).toEqual({ key: 'started', count: 10, rateFromPrevious: null })
  })

  it('skips the free steps of a course with no free lesson', () => {
    const [closed] = coursesOnSale([opening({ freeLessonCount: 0 })], offers)
    expect(courseLadder(closed, input).steps.map((step) => step.key)).toEqual(['viewed', 'touchedBuy', 'bought', 'redeemed', 'playedPaid'])
  })
})
