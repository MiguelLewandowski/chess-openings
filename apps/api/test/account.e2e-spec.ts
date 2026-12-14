import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const PERFECT_RUN = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }

describe('Account: guest upgrade (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let exerciseIds: string[]

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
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
})
