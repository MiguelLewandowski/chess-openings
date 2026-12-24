import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

describe('AuthController (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(() => resetDatabase(ctx.prisma))
  afterAll(() => app.close())

  const credentials = { email: 'student@example.com', password: 'securepass123', name: 'Student' }

  it('POST /api/auth/register → 201 + token + user', async () => {
    const res = await request(app.getHttpServer()).post('/api/auth/register').send(credentials)

    expect(res.status).toBe(201)
    expect(res.body.token).toEqual(expect.any(String))
    expect(res.body.user).toMatchObject({ email: credentials.email, name: credentials.name, xp: 0, streak: 0 })
  })

  it('POST /api/auth/register with duplicate email → 409', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send(credentials)
    const res = await request(app.getHttpServer()).post('/api/auth/register').send(credentials)

    expect(res.status).toBe(409)
  })

  it('POST /api/auth/register with a short password → 400 with the rule in English', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...credentials, password: 'short' })

    expect(res.status).toBe(400)
    expect(res.body.message).toEqual(['Password must be at least 8 characters long.'])
  })

  it('POST /api/auth/register with an invalid e-mail → 400 with the rule in English', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...credentials, email: 'not-an-email' })

    expect(res.status).toBe(400)
    expect(res.body.message).toEqual(['Enter a valid e-mail address.'])
  })

  it('POST /api/auth/login with valid credentials → 200 + token', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send(credentials)
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: credentials.email, password: credentials.password })

    expect(res.status).toBe(200)
    expect(res.body.token).toEqual(expect.any(String))
  })

  it('POST /api/auth/login with wrong password → 401', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send(credentials)
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: credentials.email, password: 'wrongpass' })

    expect(res.status).toBe(401)
  })

  describe('POST /api/auth/guest', () => {
    it('→ 201 + token for a new "Visitante" student, usable on /auth/me', async () => {
      const res = await request(app.getHttpServer()).post('/api/auth/guest')

      expect(res.status).toBe(201)
      expect(res.body.token).toEqual(expect.any(String))
      expect(res.body.user).toMatchObject({ name: 'Visitante', role: 'STUDENT', xp: 0, streak: 0 })
      expect(res.body.user.email).toMatch(/^visitante-.+@visitante\.invalid$/)

      const me = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${res.body.token}`)
      expect(me.status).toBe(200)
      expect(me.body.id).toBe(res.body.user.id)
    })

    it('two calls → two different accounts', async () => {
      const first = await request(app.getHttpServer()).post('/api/auth/guest')
      const second = await request(app.getHttpServer()).post('/api/auth/guest')

      expect(first.body.user.id).not.toBe(second.body.user.id)
      expect(first.body.user.email).not.toBe(second.body.user.email)
      expect(await ctx.prisma.user.count()).toBe(2)
    })

    it('stores no password, so nobody can log in as the guest', async () => {
      const res = await request(app.getHttpServer()).post('/api/auth/guest')
      const stored = await ctx.prisma.user.findUniqueOrThrow({ where: { id: res.body.user.id } })

      expect(stored.password).toBeNull()
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: res.body.user.email, password: '' })
      expect(login.status).not.toBe(200)
    })
  })

  it('refuses the token of an account that was deleted, instead of failing on the first write', async () => {
    const { body } = await request(app.getHttpServer()).post('/api/auth/guest')
    await ctx.prisma.user.delete({ where: { id: body.user.id } })
    const res = await request(app.getHttpServer()).get('/api/progress/reviews/due').set('Authorization', `Bearer ${body.token}`)
    expect(res.status).toBe(401)
  })

  it('GET /api/auth/me without token → 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/auth/me')
    expect(res.status).toBe(401)
  })
})
