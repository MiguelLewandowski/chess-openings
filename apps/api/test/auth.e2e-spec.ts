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

  it('POST /api/auth/register with a page of text for a name → 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...credentials, name: 'a'.repeat(81) })

    expect(res.status).toBe(400)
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

  describe('POST /api/auth/renew', () => {
    const lifeInDays = (token: string) => {
      const { iat, exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as { iat: number; exp: number }
      return (exp - iat) / 86_400
    }
    const renew = (token: string) =>
      request(app.getHttpServer()).post('/api/auth/renew').set('Authorization', `Bearer ${token}`)

    it('gives the same guest a fresh token, good for 30 days', async () => {
      const guest = await request(app.getHttpServer()).post('/api/auth/guest')
      const res = await renew(guest.body.token)

      expect(res.status).toBe(200)
      expect(res.body.user.id).toBe(guest.body.user.id)
      expect(lifeInDays(res.body.token)).toBe(30)
      const me = await request(app.getHttpServer()).get('/api/auth/me').set('Authorization', `Bearer ${res.body.token}`)
      expect(me.status).toBe(200)
    })

    it('an account gets 7 days', async () => {
      const account = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({ email: 'renova@chess.dev', password: 'secret123', name: 'Renova' })
      const res = await renew(account.body.token)

      expect(res.status).toBe(200)
      expect(lifeInDays(res.body.token)).toBe(7)
    })

    it('refuses a session ended by a password reset, a deleted account and no token', async () => {
      const reset = await request(app.getHttpServer()).post('/api/auth/guest')
      await ctx.prisma.user.update({ where: { id: reset.body.user.id }, data: { sessionVersion: { increment: 1 } } })
      expect((await renew(reset.body.token)).status).toBe(401)

      const gone = await request(app.getHttpServer()).post('/api/auth/guest')
      await ctx.prisma.user.delete({ where: { id: gone.body.user.id } })
      expect((await renew(gone.body.token)).status).toBe(401)

      expect((await request(app.getHttpServer()).post('/api/auth/renew')).status).toBe(401)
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
