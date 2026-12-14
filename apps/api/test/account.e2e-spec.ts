import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { DevMailer, MAILER } from '../src/infrastructure/services/mailer'

const PERFECT_RUN = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }

// The e-mail goes out after the answer, so the test waits for it to land in the dev outbox.
async function waitForMail(mailer: DevMailer, count: number): Promise<void> {
  for (let i = 0; i < 50 && mailer.outbox.length < count; i++) await new Promise((r) => setTimeout(r, 20))
}

const tokenFrom = (text: string): string => {
  const match = /\/redefinir-senha\?token=([^\s]+)/.exec(text)
  if (!match) throw new Error(`No reset link in: ${text}`)
  return decodeURIComponent(match[1])
}

describe('Account: guest upgrade and password reset (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let mailer: DevMailer
  let exerciseIds: string[]

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
    mailer = app.get<DevMailer>(MAILER)
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    mailer.outbox.length = 0
    const opening = await ctx.prisma.opening.create({
      data: {
        name: 'Italian Game',
        slug: 'italian-game',
        styleTags: [],
        lessons: {
          create: {
            title: 'Giuoco Piano',
            order: 1,
            exercises: { create: [{ title: 'Practice 1' }, { title: 'Practice 2' }] },
          },
        },
      },
      include: { lessons: { include: { exercises: { orderBy: { title: 'asc' } } } } },
    })
    exerciseIds = opening.lessons[0].exercises.map((e) => e.id)
  })

  afterAll(() => app.close())

  const http = () => app.getHttpServer()

  async function guestWithOneLesson() {
    const guest = await request(http()).post('/api/auth/guest')
    const done = await request(http())
      .post(`/api/progress/${exerciseIds[0]}`)
      .set('Authorization', `Bearer ${guest.body.token}`)
      .send({ ...PERFECT_RUN, attemptId: '6f1c2a5e-0b7d-4c1e-9a3f-2d8e4b6c1a90' })
    expect(done.status).toBe(201)
    return guest.body as { token: string; user: { id: string } }
  }

  describe('sign up while a guest', () => {
    it('turns the guest into the account: same id, the lesson, the XP and the streak stay', async () => {
      const guest = await guestWithOneLesson()

      const res = await request(http())
        .post('/api/auth/register')
        .set('Authorization', `Bearer ${guest.token}`)
        .send({ email: 'ana@example.com', password: 'securepass123', name: 'Ana' })

      expect(res.status).toBe(201)
      expect(res.body.user).toMatchObject({ id: guest.user.id, email: 'ana@example.com', name: 'Ana', xp: 15, streak: 1 })
      expect(await ctx.prisma.userProgress.count({ where: { userId: guest.user.id } })).toBe(1)
      expect(await ctx.prisma.practiceSubmission.count({ where: { userId: guest.user.id } })).toBe(1)
      expect(await ctx.prisma.user.count()).toBe(1)

      const login = await request(http()).post('/api/auth/login').send({ email: 'ana@example.com', password: 'securepass123' })
      expect(login.body.user).toMatchObject({ id: guest.user.id, xp: 15 })
    })

    it('still answers 409 for an e-mail in use, leaving the guest alone', async () => {
      await request(http()).post('/api/auth/register').send({ email: 'ana@example.com', password: 'securepass123' })
      const guest = await guestWithOneLesson()

      const res = await request(http())
        .post('/api/auth/register')
        .set('Authorization', `Bearer ${guest.token}`)
        .send({ email: 'ana@example.com', password: 'securepass123' })

      expect(res.status).toBe(409)
      expect(await ctx.prisma.userProgress.count({ where: { userId: guest.user.id } })).toBe(1)
    })

    it('creates a separate account when the one signed in is not a guest', async () => {
      const first = await request(http()).post('/api/auth/register').send({ email: 'ana@example.com', password: 'securepass123' })
      const res = await request(http())
        .post('/api/auth/register')
        .set('Authorization', `Bearer ${first.body.token}`)
        .send({ email: 'bia@example.com', password: 'securepass123' })

      expect(res.status).toBe(201)
      expect(res.body.user.id).not.toBe(first.body.user.id)
      expect((await ctx.prisma.user.findUnique({ where: { id: first.body.user.id } }))?.email).toBe('ana@example.com')
    })
  })

  describe('log in while a guest', () => {
    it('merges the guest progress into the account, adds the XP once and deletes the guest', async () => {
      const account = await request(http()).post('/api/auth/register').send({ email: 'ana@example.com', password: 'securepass123' })
      await request(http())
        .post(`/api/progress/${exerciseIds[1]}`)
        .set('Authorization', `Bearer ${account.body.token}`)
        .send(PERFECT_RUN)
      const guest = await guestWithOneLesson()

      const res = await request(http())
        .post('/api/auth/login')
        .set('Authorization', `Bearer ${guest.token}`)
        .send({ email: 'ana@example.com', password: 'securepass123' })

      expect(res.status).toBe(200)
      expect(res.body.user).toMatchObject({ id: account.body.user.id, xp: 30 })
      const progress = await ctx.prisma.userProgress.findMany({ where: { userId: account.body.user.id } })
      expect(progress.map((p) => p.exerciseId).sort()).toEqual([...exerciseIds].sort())
      expect(await ctx.prisma.user.findUnique({ where: { id: guest.user.id } })).toBeNull()

      // Logging in again with the old guest token merges nothing more.
      const again = await request(http())
        .post('/api/auth/login')
        .set('Authorization', `Bearer ${guest.token}`)
        .send({ email: 'ana@example.com', password: 'securepass123' })
      expect(again.body.user.xp).toBe(30)
    })

    it('keeps the guest untouched when the password is wrong', async () => {
      await request(http()).post('/api/auth/register').send({ email: 'ana@example.com', password: 'securepass123' })
      const guest = await guestWithOneLesson()

      const res = await request(http())
        .post('/api/auth/login')
        .set('Authorization', `Bearer ${guest.token}`)
        .send({ email: 'ana@example.com', password: 'wrong-password' })

      expect(res.status).toBe(401)
      expect(await ctx.prisma.userProgress.count({ where: { userId: guest.user.id } })).toBe(1)
    })
  })

  describe('forgot password', () => {
    it('answers the same for an account and for an unknown e-mail, mailing only the account', async () => {
      await request(http()).post('/api/auth/register').send({ email: 'ana@example.com', password: 'securepass123', name: 'Ana' })

      const known = await request(http()).post('/api/auth/forgot-password').send({ email: 'ana@example.com', language: 'en' })
      const unknown = await request(http()).post('/api/auth/forgot-password').send({ email: 'ninguem@example.com' })
      await waitForMail(mailer, 1)

      expect(known.status).toBe(202)
      expect(unknown.status).toBe(202)
      expect(known.body).toEqual(unknown.body)
      expect(mailer.outbox).toHaveLength(1)
      expect(mailer.outbox[0]).toMatchObject({ to: 'ana@example.com', subject: 'Your Casa Philidor password' })
      expect(mailer.outbox[0].text).toContain('http://localhost:3000/redefinir-senha?token=')
    })

    it('stores only a hash of the token', async () => {
      await request(http()).post('/api/auth/register').send({ email: 'ana@example.com', password: 'securepass123' })
      await request(http()).post('/api/auth/forgot-password').send({ email: 'ana@example.com' })
      await waitForMail(mailer, 1)

      const token = tokenFrom(mailer.outbox[0].text)
      const stored = await ctx.prisma.passwordResetToken.findMany()
      expect(stored).toHaveLength(1)
      expect(stored[0].tokenHash).not.toContain(token)
      expect(stored[0].expiresAt.getTime() - stored[0].createdAt.getTime()).toBeCloseTo(60 * 60 * 1000, -3)
    })

    it('resets with the link: new password works, old one and old sessions stop, the link works once', async () => {
      const account = await request(http()).post('/api/auth/register').send({ email: 'ana@example.com', password: 'securepass123' })
      const oldToken = account.body.token
      expect((await request(http()).get('/api/auth/me').set('Authorization', `Bearer ${oldToken}`)).status).toBe(200)

      await request(http()).post('/api/auth/forgot-password').send({ email: 'ana@example.com' })
      await waitForMail(mailer, 1)
      const token = tokenFrom(mailer.outbox[0].text)

      const reset = await request(http()).post('/api/auth/reset-password').send({ token, password: 'novaSenha456' })
      expect(reset.status).toBe(204)

      const withNew = await request(http()).post('/api/auth/login').send({ email: 'ana@example.com', password: 'novaSenha456' })
      expect(withNew.status).toBe(200)
      expect((await request(http()).get('/api/auth/me').set('Authorization', `Bearer ${withNew.body.token}`)).status).toBe(200)
      const withOld = await request(http()).post('/api/auth/login').send({ email: 'ana@example.com', password: 'securepass123' })
      expect(withOld.status).toBe(401)
      expect((await request(http()).get('/api/auth/me').set('Authorization', `Bearer ${oldToken}`)).status).toBe(401)

      const reused = await request(http()).post('/api/auth/reset-password').send({ token, password: 'b'.repeat(12) })
      expect(reused.status).toBe(400)
    })

    it('refuses an unknown token and a short password', async () => {
      const unknown = await request(http()).post('/api/auth/reset-password').send({ token: 'inventado', password: 'novaSenha456' })
      expect(unknown.status).toBe(400)

      const short = await request(http()).post('/api/auth/reset-password').send({ token: 'inventado', password: 'curta' })
      expect(short.status).toBe(400)
      expect(short.body.message).toEqual(['Password must be at least 8 characters long.'])
    })

    it('mails no guest', async () => {
      const guest = await request(http()).post('/api/auth/guest')
      await request(http()).post('/api/auth/forgot-password').send({ email: guest.body.user.email })
      await new Promise((r) => setTimeout(r, 200))
      expect(mailer.outbox).toHaveLength(0)
    })
  })
})
