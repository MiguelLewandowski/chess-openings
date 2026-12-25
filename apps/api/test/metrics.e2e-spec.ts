import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { getClientIpSecret } from '../src/common/env'
import { CLIENT_IP_HEADER, CLIENT_IP_SECRET_HEADER } from '../src/common/client-ip-throttler.guard'

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const fromVisitor = (ip: string) => ({ [CLIENT_IP_HEADER]: ip, [CLIENT_IP_SECRET_HEADER]: getClientIpSecret() })

describe('Owner numbers (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(() => resetDatabase(ctx.prisma))

  afterAll(() => app.close())

  const http = () => app.getHttpServer()

  const send = (body: Record<string, unknown>, headers: Record<string, string> = {}) => {
    const req = request(http()).post('/api/events')
    for (const [name, value] of Object.entries(headers)) req.set(name, value)
    return req.send(body)
  }

  async function account(email: string, role: 'STUDENT' | 'ADMIN' = 'STUDENT'): Promise<{ token: string; id: string }> {
    const reg = await request(http()).post('/api/auth/register').send({ email, password: 'securepass123', name: email })
    if (role === 'ADMIN') await ctx.prisma.user.update({ where: { email }, data: { role } })
    const login = await request(http()).post('/api/auth/login').send({ email, password: 'securepass123' })
    return { token: login.body.token, id: reg.body.user.id }
  }

  async function lesson(): Promise<string> {
    const opening = await ctx.prisma.opening.create({
      data: { name: 'Italiana', slug: 'italiana', lessons: { create: [{ title: 'Lição 1', order: 1 }] } },
      include: { lessons: true },
    })
    return opening.lessons[0].id
  }

  // Three lessons, the first two free, on sale at an example shop.
  async function courseOnSale(): Promise<{ lessons: string[]; practices: string[] }> {
    const opening = await ctx.prisma.opening.create({
      data: {
        name: 'Defesa do Professor', slug: 'defesa-do-professor', accessMode: 'PAID', freeLessonCount: 2,
        lessons: { create: [1, 2, 3].map((order) => ({ title: `Lição ${order}`, order, exercises: { create: [{ title: 'Prática' }] } })) },
      },
      include: { lessons: { orderBy: { order: 'asc' }, include: { exercises: true } } },
    })
    await ctx.prisma.courseOffer.create({ data: { course: opening.slug, buyUrl: 'https://loja.example/curso', priceText: 'R$ 10' } })
    return { lessons: opening.lessons.map((each) => each.id), practices: opening.lessons.map((each) => each.exercises[0].id) }
  }

  describe('POST /api/events', () => {
    it('counts a visit once a day per visitor and keeps neither the IP nor the browser', async () => {
      expect((await send({ type: 'visit', userAgent: CHROME }, fromVisitor('203.0.113.5'))).status).toBe(204)
      expect((await send({ type: 'visit', userAgent: CHROME }, fromVisitor('203.0.113.5'))).status).toBe(204)
      expect((await send({ type: 'visit', userAgent: CHROME }, fromVisitor('198.51.100.9'))).status).toBe(204)

      const rows = await ctx.prisma.productEvent.findMany()
      expect(rows).toHaveLength(2)
      for (const row of rows) {
        expect(row).toMatchObject({ type: 'VISIT', userId: null, lessonId: null })
        expect(JSON.stringify(row)).not.toMatch(/203\.0\.113\.5|198\.51\.100\.9|Chrome/)
      }
      expect(await ctx.prisma.visitorSalt.count()).toBe(1)
      expect(rows.every((row) => row.address !== null)).toBe(true)
    })

    it('counts at most five browsers from one address a day', async () => {
      for (let i = 0; i < 7; i++) await send({ type: 'visit', userAgent: `${CHROME} ${i}` }, fromVisitor('203.0.113.5'))
      await send({ type: 'visit', userAgent: CHROME }, fromVisitor('198.51.100.9'))
      expect(await ctx.prisma.productEvent.count({ where: { type: 'VISIT' } })).toBe(6)
    })

    it('does not create a salt for a day older than the newest one', async () => {
      await ctx.prisma.visitorSalt.create({ data: { day: '2999-01-01', salt: 'future' } })
      expect((await send({ type: 'visit', userAgent: CHROME }, fromVisitor('203.0.113.5'))).status).toBe(204)
      expect(await ctx.prisma.productEvent.count()).toBe(0)
      expect(await ctx.prisma.visitorSalt.findMany({ select: { day: true } })).toEqual([{ day: '2999-01-01' }])
    })

    it('records where a visit came from, only from the closed list', async () => {
      expect((await send({ type: 'visit', userAgent: CHROME, source: 'youtube' }, fromVisitor('203.0.113.5'))).status).toBe(204)
      expect((await send({ type: 'visit', userAgent: CHROME, source: 'https://exemplo.com/fulano' }, fromVisitor('198.51.100.9'))).status).toBe(400)
      expect(await ctx.prisma.productEvent.findMany({ select: { source: true } })).toEqual([{ source: 'youtube' }])
    })

    it('counts a finished demonstration and a diagnosis without the account, even with a session', async () => {
      const { token } = await account('aluno@gmail.com')
      const headers = { ...fromVisitor('203.0.113.5'), Authorization: `Bearer ${token}` }
      for (const type of ['demo_done', 'diagnosis_ready', 'demo_done']) expect((await send({ type, userAgent: CHROME }, headers)).status).toBe(204)
      const rows = await ctx.prisma.productEvent.findMany({ where: { type: { in: ['DEMO_DONE', 'DIAGNOSIS_READY'] } }, orderBy: { createdAt: 'asc' } })
      expect(rows.map((row) => [row.type, row.userId])).toEqual([['DEMO_DONE', null], ['DIAGNOSIS_READY', null]])
    })

    it('counts the page of a course and the touch in Buy once a day, linked to no account', async () => {
      await courseOnSale()
      const { token } = await account('aluno@gmail.com')
      const headers = { ...fromVisitor('203.0.113.5'), Authorization: `Bearer ${token}` }
      const course = 'defesa-do-professor'
      const bodies = [
        { type: 'course_view', course, source: 'youtube' },
        { type: 'course_view', course },
        { type: 'buy_click', course, place: 'fim' },
        { type: 'buy_click', course, place: 'fim' },
        { type: 'buy_click', course, place: 'curso' },
      ]
      for (const body of bodies) expect((await send({ ...body, userAgent: CHROME }, headers)).status).toBe(204)

      const rows = await ctx.prisma.productEvent.findMany({ where: { course: { not: null } }, orderBy: { createdAt: 'asc' } })
      expect(rows.map((row) => [row.type, row.course, row.place, row.source, row.userId])).toEqual([
        ['COURSE_VIEW', course, null, 'youtube', null],
        ['BUY_CLICK', course, 'fim', null, null],
        ['BUY_CLICK', course, 'curso', null, null],
      ])
    })

    it('does not record a course that does not exist, a draft or an unknown place, and bothers nobody', async () => {
      await courseOnSale()
      await ctx.prisma.opening.create({ data: { name: 'Rascunho', slug: 'rascunho', status: 'DRAFT' } })
      const bodies = [
        { type: 'course_view', course: 'nao-existe' },
        { type: 'course_view', course: 'rascunho' },
        { type: 'course_view' },
        { type: 'buy_click', course: 'defesa-do-professor', place: 'rodape' },
        { type: 'buy_click', course: 'nao-existe', place: 'fim' },
      ]
      for (const body of bodies) expect((await send({ ...body, userAgent: CHROME }, fromVisitor('203.0.113.5'))).status).toBe(204)
      expect(await ctx.prisma.productEvent.count()).toBe(0)
    })

    it('does not count robots', async () => {
      expect((await send({ type: 'visit', userAgent: 'Googlebot/2.1' }, fromVisitor('203.0.113.5'))).status).toBe(204)
      expect(await ctx.prisma.productEvent.count()).toBe(0)
    })

    it('records a lesson start only with a session', async () => {
      expect((await send({ type: 'lesson_start', lessonId: 'l1' })).status).toBe(400)
      expect((await send({ type: 'session_done' })).status).toBe(400)

      const { token, id } = await account('aluno@gmail.com')
      const auth = { Authorization: `Bearer ${token}` }
      const lessonId = await lesson()
      expect((await send({ type: 'lesson_start', lessonId }, auth)).status).toBe(204)
      expect((await send({ type: 'lesson_start', lessonId }, auth)).status).toBe(204)

      expect(await ctx.prisma.productEvent.findMany({ where: { type: 'LESSON_START' } })).toEqual([
        expect.objectContaining({ userId: id, lessonId }),
      ])
    })

    it('refuses the start of a lesson that does not exist', async () => {
      const { token } = await account('aluno@gmail.com')
      expect((await send({ type: 'lesson_start', lessonId: 'nao-existe' }, { Authorization: `Bearer ${token}` })).status).toBe(400)
      expect(await ctx.prisma.productEvent.count({ where: { type: 'LESSON_START' } })).toBe(0)
    })

    it('refuses an unknown type and a sign-up sent by a client', async () => {
      expect((await send({ type: 'purchase' })).status).toBe(400)
      expect((await send({ type: 'signup' })).status).toBe(400)
    })

    it('counts the sign-up when the account is created, and when a guest signs up', async () => {
      const { id } = await account('nova@gmail.com')
      const guest = await request(http()).post('/api/auth/guest')
      await request(http())
        .post('/api/auth/register')
        .set('Authorization', `Bearer ${guest.body.token}`)
        .send({ email: 'era-visitante@gmail.com', password: 'securepass123' })

      const signups = await ctx.prisma.productEvent.findMany({ where: { type: 'SIGNUP' }, orderBy: { createdAt: 'asc' } })
      expect(signups.map((row) => row.userId)).toEqual([id, guest.body.user.id])
    })
  })

  describe('GET /api/admin/metrics/courses', () => {
    const read = (token: string, query = '') => request(http()).get(`/api/admin/metrics/courses${query}`).set('Authorization', `Bearer ${token}`)

    it('is only for the admin, and empty while nothing is on sale', async () => {
      const { token: student } = await account('aluno@gmail.com')
      expect((await read(student)).status).toBe(403)
      const { token } = await account('dono@gmail.com', 'ADMIN')
      await lesson()
      expect((await read(token).expect(200)).body).toEqual([])
    })

    it('follows one person from the course page to the first paid lesson', async () => {
      const { token, id: owner } = await account('dono@gmail.com', 'ADMIN')
      const { id } = await account('aluna@gmail.com')
      const { lessons, practices } = await courseOnSale()
      const course = 'defesa-do-professor'
      const old = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000)
      const practice = (userId: string, exerciseId: string, attemptId: string, createdAt = new Date()) =>
        ctx.prisma.practiceSubmission.create({ data: { userId, attemptId, exerciseId, quality: 5, xpEarned: 10, createdAt } })

      await send({ type: 'course_view', course, source: 'youtube', userAgent: CHROME }, fromVisitor('203.0.113.5'))
      await send({ type: 'buy_click', course, place: 'fim', userAgent: CHROME }, fromVisitor('203.0.113.5'))
      await send({ type: 'buy_click', course, place: 'curso', userAgent: CHROME }, fromVisitor('203.0.113.5'))
      await ctx.prisma.productEvent.create({ data: { type: 'LESSON_START', day: '2026-12-25', key: 's1', userId: id, lessonId: lessons[0] } })
      for (const [i, exercise] of practices.entries()) await practice(id, exercise, `a${i}`)
      await practice(id, practices[1], 'de-novo')
      // The owner trying it out, and who finished it 20 days ago and is only reviewing.
      await practice(owner, practices[1], 'dono')
      const { id: veteran } = await account('veterana@gmail.com')
      await practice(veteran, practices[1], 'antes', old)
      await practice(veteran, practices[1], 'agora')
      for (const [orderId, status] of [['HP1', 'APPROVED'], ['HP2', 'REVERSED']] as const) {
        await ctx.prisma.courseSale.create({ data: { platform: 'HOTMART', orderId, productId: '1', course, status } })
      }
      await ctx.prisma.courseAccess.create({ data: { userId: id, course, source: 'CODE' } })

      const { body } = await read(token, '?days=7').expect(200)
      expect(body).toHaveLength(1)
      expect(body[0]).toMatchObject({ course, name: 'Defesa do Professor', refunds: 1, enough: false, worst: null })
      expect(body[0].steps.map((step: { key: string; count: number }) => [step.key, step.count])).toEqual([
        ['viewed', 1],
        ['started', 1],
        ['finishedFree', 1],
        ['touchedBuy', 1],
        ['bought', 2],
        ['redeemed', 1],
        ['playedPaid', 1],
      ])
      expect(body[0].places).toEqual([{ place: 'curso', people: 1 }, { place: 'fim', people: 1 }])
      expect(body[0].sources).toEqual([{ source: 'youtube', visitors: 1 }])
      // In 30 days the veteran's first time counts too.
      expect((await read(token)).body[0].steps[2]).toMatchObject({ key: 'finishedFree', count: 2 })
    })
  })

  describe('GET /api/admin/metrics', () => {
    const read = (token?: string, query = '') => {
      const req = request(http()).get(`/api/admin/metrics${query}`)
      return token ? req.set('Authorization', `Bearer ${token}`) : req
    }

    it('answers 401 without a session and 403 to a student', async () => {
      expect((await read()).status).toBe(401)
      const { token } = await account('aluno@gmail.com')
      expect((await read(token)).status).toBe(403)
    })

    it('gives the admin the numbers, without counting the admin', async () => {
      const { token } = await account('dono@gmail.com', 'ADMIN')
      await account('aluno@gmail.com')
      await send({ type: 'visit', userAgent: CHROME }, fromVisitor('203.0.113.5'))

      const res = await read(token, '?days=7')

      expect(res.status).toBe(200)
      expect(res.body).toMatchObject({ days: 7 })
      expect(res.body.daily).toHaveLength(7)
      expect(res.body.funnel.map((step: { key: string; count: number }) => [step.key, step.count])).toEqual([
        ['visitors', 1],
        ['startedLesson', 0],
        ['completedLesson', 0],
        ['returnedDay1', 0],
        ['returnedWeek1', 0],
      ])
      expect(res.body.totals).toMatchObject({ visitors: 1, signups: 1 })
      expect(res.body.registration).toEqual({ accounts: 1, registered: 1 })
      expect(res.body.trackingSince.visits).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })

    it('throws away the salts of past days when the numbers are read', async () => {
      const { token } = await account('dono@gmail.com', 'ADMIN')
      await ctx.prisma.visitorSalt.create({ data: { day: '2000-01-01', salt: 'old' } })
      expect((await read(token)).status).toBe(200)
      expect(await ctx.prisma.visitorSalt.count({ where: { day: '2000-01-01' } })).toBe(0)
    })

    it('counts reviews and completions with the history before the window', async () => {
      const { token } = await account('dono@gmail.com', 'ADMIN')
      const { id } = await account('aluna@gmail.com')
      const lessonId = await lesson()
      const exercise = await ctx.prisma.exercise.create({ data: { title: 'Prática', lessonId } })
      const old = new Date(Date.now() - 200 * 24 * 60 * 60 * 1000)
      // Finished in the past, reviewed today: a review, not a new completed lesson.
      await ctx.prisma.practiceSubmission.create({ data: { userId: id, attemptId: 'a1', exerciseId: exercise.id, quality: 5, xpEarned: 10, createdAt: old } })
      await ctx.prisma.practiceSubmission.create({ data: { userId: id, attemptId: 'a2', exerciseId: exercise.id, quality: 5, xpEarned: 5 } })
      await ctx.prisma.userProgress.create({ data: { userId: id, exerciseId: exercise.id } })

      const res = await read(token, '?days=7')
      expect(res.body.totals).toMatchObject({ reviews: 1, lessonsCompleted: 0 })
      expect(res.body.dropOff).toEqual([expect.objectContaining({ lessonId, started: 1, completed: 1, stopped: 0 })])
    })

    it('counts who came back only for puzzles or a game, without taking it for a lesson', async () => {
      const { token } = await account('dono@gmail.com', 'ADMIN')
      const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000)
      const { id: solver } = await account('aluna@gmail.com')
      const { id: gone } = await account('aluno@gmail.com')
      await ctx.prisma.user.updateMany({ where: { id: { in: [solver, gone] } }, data: { createdAt: daysAgo(15) } })
      const puzzle = await ctx.prisma.puzzle.create({ data: { lichessId: 'p1', fen: '8/8/8/8/8/8/8/K6k w - - 0 1', moves: 'a1a2 h1h2', rating: 800, band: 16, themes: [] } })
      await ctx.prisma.puzzleAttempt.create({
        data: { userId: solver, attemptId: 'a1', puzzleId: puzzle.id, result: 'solved', rated: true, ratingBefore: 800, ratingAfter: 810, xpEarned: 3, source: 'adaptive', createdAt: daysAgo(7) },
      })

      const res = await read(token, '?days=30')

      const weeks: { returned: number; eligible: number }[] = res.body.retention.flatMap((cohort: { weeks: ({ returned: number } | null)[] }) => cohort.weeks.slice(0, 1))
      expect(weeks.find((week) => week !== null)).toEqual({ returned: 1, eligible: 2 })
      expect(res.body.funnel.find((step: { key: string }) => step.key === 'startedLesson').count).toBe(0)
      expect(res.body.dropOff).toEqual([])
    })

    it('accepts only 7, 30 or 90 days', async () => {
      const { token } = await account('dono@gmail.com', 'ADMIN')
      expect((await read(token, '?days=15')).status).toBe(400)
    })
  })
})
