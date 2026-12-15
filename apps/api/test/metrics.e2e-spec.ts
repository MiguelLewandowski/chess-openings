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
    })

    it('does not count robots', async () => {
      expect((await send({ type: 'visit', userAgent: 'Googlebot/2.1' }, fromVisitor('203.0.113.5'))).status).toBe(204)
      expect(await ctx.prisma.productEvent.count()).toBe(0)
    })

    it('records a lesson start only with a session', async () => {
      expect((await send({ type: 'lesson_start', lessonId: 'l1' })).status).toBe(400)

      const { token, id } = await account('aluno@gmail.com')
      const auth = { Authorization: `Bearer ${token}` }
      expect((await send({ type: 'lesson_start', lessonId: 'l1' }, auth)).status).toBe(204)
      expect((await send({ type: 'lesson_start', lessonId: 'l1' }, auth)).status).toBe(204)

      expect(await ctx.prisma.productEvent.findMany({ where: { type: 'LESSON_START' } })).toEqual([
        expect.objectContaining({ userId: id, lessonId: 'l1' }),
      ])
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
        ['registered', 0],
        ['returnedDay1', 0],
        ['returnedWeek1', 0],
      ])
      expect(res.body.totals).toMatchObject({ visitors: 1, signups: 1 })
      expect(res.body.trackingSince.visits).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })

    it('accepts only 7, 30 or 90 days', async () => {
      const { token } = await account('dono@gmail.com', 'ADMIN')
      expect((await read(token, '?days=15')).status).toBe(400)
    })
  })
})
