import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { getClientIpSecret } from '../src/common/env'
import { CLIENT_IP_HEADER, CLIENT_IP_SECRET_HEADER } from '../src/common/client-ip-throttler.guard'

const english = { family: 'English Opening', color: 'white', platform: 'chesscom', language: 'pt' }
const fromVisitor = (ip: string) => ({ [CLIENT_IP_HEADER]: ip, [CLIENT_IP_SECRET_HEADER]: getClientIpSecret() })

describe('Course requests (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(() => resetDatabase(ctx.prisma))

  afterAll(() => app.close())

  const http = () => app.getHttpServer()

  const ask = (body: Record<string, unknown>, headers: Record<string, string> = {}) => {
    const req = request(http()).post('/api/course-requests')
    for (const [name, value] of Object.entries(headers)) req.set(name, value)
    return req.send(body)
  }

  async function tokenFor(email: string, role: 'STUDENT' | 'ADMIN' = 'STUDENT'): Promise<{ token: string; id: string }> {
    const reg = await request(http()).post('/api/auth/register').send({ email, password: 'securepass123', name: email })
    if (role === 'ADMIN') await ctx.prisma.user.update({ where: { email }, data: { role } })
    const login = await request(http()).post('/api/auth/login').send({ email, password: 'securepass123' })
    return { token: login.body.token, id: reg.body.user.id }
  }

  it('records an anonymous request without keeping the raw IP', async () => {
    const res = await ask(english, fromVisitor('203.0.113.5'))

    expect(res.status).toBe(201)
    expect(res.body).toEqual({ created: true })
    const rows = await ctx.prisma.courseRequest.findMany()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ family: 'English Opening', familyKey: 'english opening', color: 'white', userId: null })
    expect(rows[0].requester).toMatch(/^visitor:/)
    expect(rows[0].requester).not.toContain('203.0.113.5')
  })

  it('is idempotent for the same visitor, opening and color on the same day', async () => {
    expect((await ask(english, fromVisitor('203.0.113.5'))).body).toEqual({ created: true })
    const again = await ask({ ...english, family: 'English Opening, Agincourt Defense' }, fromVisitor('203.0.113.5'))
    expect(again.status).toBe(201)
    expect(again.body).toEqual({ created: false })
    expect((await ask(english, fromVisitor('203.0.113.6'))).body).toEqual({ created: true })
    expect((await ask({ ...english, color: 'black' }, fromVisitor('203.0.113.5'))).body).toEqual({ created: true })

    expect(await ctx.prisma.courseRequest.count()).toBe(3)
  })

  it('keeps the account of a signed-in player, once a day whatever the address', async () => {
    const { token, id } = await tokenFor('aluno@example.com')
    const auth = { Authorization: `Bearer ${token}` }

    expect((await ask(english, { ...auth, ...fromVisitor('203.0.113.5') })).body).toEqual({ created: true })
    expect((await ask(english, { ...auth, ...fromVisitor('198.51.100.9') })).body).toEqual({ created: false })

    const rows = await ctx.prisma.courseRequest.findMany()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ userId: id, requester: `user:${id}` })
  })

  it.each([
    ['no family', { ...english, family: undefined }],
    ['an empty family', { ...english, family: '   ' }],
    ['a family too long', { ...english, family: 'x'.repeat(81) }],
    ['a color that does not exist', { ...english, color: 'green' }],
    ['an unknown platform', { ...english, platform: 'fics' }],
    ['an unknown language', { ...english, language: 'de' }],
  ])('answers 400 for %s', async (_case, body) => {
    expect((await ask(body)).status).toBe(400)
    expect(await ctx.prisma.courseRequest.count()).toBe(0)
  })

  describe('admin ranking', () => {
    const ranking = (token?: string) => {
      const req = request(http()).get('/api/admin/course-requests')
      return token ? req.set('Authorization', `Bearer ${token}`) : req
    }

    it('is closed to visitors (401) and to students (403)', async () => {
      const { token } = await tokenFor('aluno@example.com')

      expect((await ranking()).status).toBe(401)
      expect((await ranking(token)).status).toBe(403)
    })

    it('ranks the requests by opening and color for an admin, with the last 30 days apart', async () => {
      const { token: admin } = await tokenFor('admin@example.com', 'ADMIN')
      const { token: student } = await tokenFor('aluno@example.com')
      await ask(english, fromVisitor('203.0.113.1'))
      await ask({ ...english, family: 'English Opening' }, fromVisitor('203.0.113.2'))
      await ask({ ...english, platform: 'lichess' }, { Authorization: `Bearer ${student}` })
      await ask({ ...english, color: 'black', family: 'Slav Defense' }, fromVisitor('203.0.113.1'))
      // An old request: counts in the total, not in the last 30 days.
      await ctx.prisma.courseRequest.create({
        data: {
          family: 'English Opening',
          familyKey: 'english opening',
          color: 'white',
          platform: 'lichess',
          language: 'en',
          requester: 'visitor:old',
          day: '2026-01-01',
          createdAt: new Date('2026-01-01T12:00:00Z'),
        },
      })

      const res = await ranking(admin)

      expect(res.status).toBe(200)
      expect(res.body).toEqual([
        expect.objectContaining({ family: 'English Opening', color: 'white', total: 4, last30Days: 3, signedInPlayers: 1 }),
        expect.objectContaining({ family: 'Slav Defense', color: 'black', total: 1, last30Days: 1, signedInPlayers: 0 }),
      ])
      expect(typeof res.body[0].lastRequestedAt).toBe('string')
    })
  })
})

describe('Course requests rate limit (e2e)', () => {
  let app: INestApplication

  beforeEach(async () => {
    // The suite above stubs the guard; this one is about the limit, so the real guard is back.
    jest.restoreAllMocks()
    app = (await createTestApp(undefined, { rateLimit: true })).app
  })

  afterEach(() => app.close())

  it('allows 10 requests a minute per visitor', async () => {
    const ask = (ip: string, i: number) =>
      request(app.getHttpServer())
        .post('/api/course-requests')
        .set(fromVisitor(ip))
        .send({ ...english, family: `Opening ${i}` })

    for (let i = 0; i < 10; i++) expect((await ask('203.0.113.50', i)).status).toBe(201)

    expect((await ask('203.0.113.50', 10)).status).toBe(429)
    expect((await ask('203.0.113.51', 11)).status).toBe(201)
  })
})
