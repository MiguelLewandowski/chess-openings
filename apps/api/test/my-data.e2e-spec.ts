import request from 'supertest'
import { Prisma } from '@prisma/client'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { ACCOUNT_DATA, NOT_EXPORTED } from '../src/modules/account/account-data.query'
import { AuthService } from '../src/modules/auth/auth.service'
import { RetentionScheduler } from '../src/modules/retention/retention.scheduler'
import { RetentionService } from '../src/modules/retention/retention.service'

const DAY_MS = 24 * 60 * 60 * 1000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS)
const PASSWORD = 'securepass123'

const model = (name: string) => Prisma.dmmf.datamodel.models.find((m) => m.name === name)!
// Every column of the schema that points at a User, whatever its name.
const LINKS_TO_USER = Prisma.dmmf.datamodel.models.flatMap((m) =>
  m.fields.filter((f) => f.type === 'User' && f.relationFromFields?.length).map((f) => ({ model: m.name, column: f.relationFromFields![0] })),
)

describe('My data: download, delete, forget (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })
  beforeEach(() => resetDatabase(ctx.prisma))
  afterAll(() => app.close())

  const http = () => app.getHttpServer()
  const as = (token: string) => ({ Authorization: `Bearer ${token}` })

  async function signUp(email = 'ana@example.com') {
    const res = await request(http()).post('/api/auth/register').send({ email, password: PASSWORD, name: 'Ana' })
    return { token: res.body.token as string, id: res.body.user.id as string }
  }

  async function guest() {
    const res = await request(http()).post('/api/auth/guest')
    return { token: res.body.token as string, id: res.body.user.id as string }
  }

  // One row in every table that keeps something about a student.
  async function studyEverything(userId: string) {
    const { prisma } = ctx
    const opening = await prisma.opening.create({
      data: { name: `Italiana ${userId}`, slug: `italiana-${userId}`, styleTags: [], lessons: { create: { title: 'Giuoco Piano', order: 1, exercises: { create: { title: 'Prática' } } } } },
      include: { lessons: { include: { exercises: true } } },
    })
    const exerciseId = opening.lessons[0].exercises[0].id
    const puzzle = await prisma.puzzle.create({ data: { lichessId: `p-${userId}`, fen: '8/8/8/8/8/8/8/8 w - - 0 1', moves: 'e2e4 e7e5', rating: 900, band: 9, themes: [], openingTags: [] } })
    const teacher = await prisma.user.create({ data: { email: `prof-${userId}@example.com`, role: 'TEACHER' } })
    const room = await prisma.classroom.create({ data: { name: 'Turma', inviteCode: `T-${userId}`, teacherId: teacher.id } })
    await prisma.enrollment.create({ data: { studentId: userId, classroomId: room.id } })
    await prisma.userProgress.create({ data: { userId, exerciseId } })
    await prisma.practiceSubmission.create({ data: { userId, exerciseId, attemptId: 'a', quality: 5, xpEarned: 15, missedMoves: ['m1'] } })
    await prisma.userAchievement.create({ data: { userId, key: 'first-lesson' } })
    await prisma.pomodoroSession.create({ data: { userId, startedAt: daysAgo(1), endedAt: new Date(), xpEarned: 5 } })
    await prisma.sparringGame.create({ data: { userId, gameId: 'g', startFen: 'x', moves: ['e4'], player: 'white', ending: 'win', studentMoves: 1, xpEarned: 5 } })
    await prisma.userOpeningChoice.create({ data: { userId, family: 'italiana', style: 'BALANCED' } })
    await prisma.courseAccess.create({ data: { userId, course: 'italiana', source: 'CODE' } })
    await prisma.coursePurchase.create({ data: { paymentId: `pi_${userId}`, userId, course: 'italiana', email: `ana-${userId}@example.com`, language: 'pt', amount: 100, currency: 'USD', presale: false, paidAt: new Date() } })
    await prisma.courseRequest.create({ data: { userId, requester: `user:${userId}`, family: 'English', familyKey: 'english', color: 'white', platform: 'lichess', language: 'pt', day: '2026-12-01' } })
    await prisma.passwordResetToken.create({ data: { userId, tokenHash: `h-${userId}`, expiresAt: new Date() } })
    await prisma.studyReminderSent.create({ data: { userId, day: '2026-12-01' } })
    await prisma.productEvent.create({ data: { userId, type: 'LESSON_START', day: '2026-12-01', key: `k-${userId}` } })
    await prisma.puzzleProfile.create({ data: { userId, rating: 900 } })
    await prisma.puzzleAttempt.create({ data: { userId, attemptId: 'a', puzzleId: puzzle.id, result: 'solved', rated: true, ratingBefore: 900, ratingAfter: 910, xpEarned: 5, source: 'daily' } })
    await prisma.puzzleRushRun.create({ data: { userId, puzzleIds: [puzzle.id] } })
    await prisma.puzzleServe.create({ data: { userId, puzzleId: puzzle.id } })
    const mistake = await prisma.gameMistake.create({
      data: { userId, platform: 'lichess', gameId: 'g', ply: 3, fen: 'x', playedMove: 'e2e4', playedSan: 'e4', bestMove: 'd2d4', bestSan: 'd4', kind: 'missed' },
    })
    await prisma.gameMistakeAttempt.create({ data: { userId, attemptId: 'a', mistakeId: mistake.id, result: 'solved', quality: 5, xpEarned: 5 } })
    const card = await prisma.safetyCard.create({ data: { userId, puzzleId: puzzle.id, kind: 'hanging' } })
    await prisma.safetyAttempt.create({ data: { userId, attemptId: 'a', cardId: card.id, result: 'solved', quality: 5, xpEarned: 5, squares: [] } })
    const own = await prisma.repertoireMove.create({ data: { userId, color: 'black', positionKey: 'x', nextKey: 'y', line: 'd4', san: 'd5', source: 'OWN', nextReview: new Date() } })
    await prisma.repertoireAttempt.create({ data: { userId, attemptId: 'a', moveId: own.id, result: 'solved', quality: 5, xpEarned: 5 } })
    await prisma.assistantUsage.create({ data: { userId, day: '2026-12-01', count: 2 } })
    await prisma.coordinateRound.create({ data: { userId, roundId: 'r', kind: 'name', mode: 'timed', side: 'white', correct: 1, total: 1, bestCombo: 1, xpEarned: 1 } })
  }

  // Bought with an e-mail of its own: only the code ties it to the account.
  async function buy(userId: string, orderId: string, email: string, used: boolean) {
    const { prisma } = ctx
    const code = await prisma.accessCode.create({ data: { code: orderId, course: `paid-${orderId}` } })
    await prisma.courseSale.create({ data: { platform: 'HOTMART', orderId, productId: 'p', status: 'APPROVED', course: code.course, email, codeId: code.id } })
    if (used) await prisma.courseAccess.create({ data: { userId, course: code.course, source: 'CODE', codeId: code.id } })
  }

  const rowsOf = async (userId: string) => {
    const counts: Record<string, number> = {}
    for (const { model: name, column } of LINKS_TO_USER) {
      const [{ n }] = await ctx.prisma.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM "${name}" WHERE "${column}" = $1`, userId)
      counts[`${name}.${column}`] = n
    }
    return counts
  }

  describe('download', () => {
    it('knows every column and relation of a user: a new one enters the file or the list of what stays out', () => {
      const known = [...Object.keys(ACCOUNT_DATA), ...Object.keys(NOT_EXPORTED)].sort()
      expect(known).toEqual(model('User').fields.map((f) => f.name).sort())
    })

    it('hands over the study with the names of the lessons, and no secret', async () => {
      const { token, id } = await signUp()
      await studyEverything(id)
      await buy(id, 'pedido', 'ana@example.com', false)

      const res = await request(http()).get('/api/account/data').set(as(token))

      expect(res.status).toBe(200)
      expect(res.body).toMatchObject({ email: 'ana@example.com', name: 'Ana', courseRequests: [{ family: 'English' }], courseAccesses: [{ course: 'italiana' }] })
      expect(res.body.progress[0].exercise.lesson).toMatchObject({ title: 'Giuoco Piano', opening: { name: `Italiana ${id}` } })
      expect(res.body.gameMistakes[0].attempts).toHaveLength(1)
      for (const [field, value] of Object.entries(res.body)) if (Array.isArray(value) && field !== 'frozenDays') expect([field, value.length]).not.toEqual([field, 0])
      const stored = await ctx.prisma.user.findUniqueOrThrow({ where: { id } })
      expect(JSON.stringify(res.body)).not.toContain(stored.password)
      expect(JSON.stringify(res.body)).not.toContain(`h-${id}`)
    })

    it("is closed without a session and never shows someone else's", async () => {
      expect((await request(http()).get('/api/account/data')).status).toBe(401)
      const ana = await signUp()
      await studyEverything(ana.id)
      const bia = await signUp('bia@example.com')
      const res = await request(http()).get('/api/account/data').set(as(bia.token))
      expect(res.body).toMatchObject({ email: 'bia@example.com', progress: [], gameMistakes: [] })
    })
  })

  describe('delete', () => {
    const remove = (token: string, body: object = {}) => request(http()).post('/api/account/delete').set(as(token)).send(body)

    it('takes every row of the account and nobody else’s, and ends its sessions', async () => {
      const ana = await signUp()
      const bia = await signUp('bia@example.com')
      await studyEverything(ana.id)
      await studyEverything(bia.id)
      const before = await rowsOf(ana.id)
      // The two an administrator or teacher has: such an account is refused (below).
      const notAStudents = ['AccessCode.createdById', 'Classroom.teacherId']
      for (const [link, n] of Object.entries(before)) expect([link, n > 0]).toEqual([link, !notAStudents.includes(link)])
      const biaBefore = await rowsOf(bia.id)

      const res = await remove(ana.token, { password: PASSWORD })

      expect(res.status).toBe(204)
      expect(await ctx.prisma.user.findUnique({ where: { id: ana.id } })).toBeNull()
      expect(Object.values(await rowsOf(ana.id)).every((n) => n === 0)).toBe(true)
      expect(await ctx.prisma.courseRequest.count({ where: { requester: `user:${ana.id}` } })).toBe(0)
      expect(await rowsOf(bia.id)).toEqual(biaBefore)
      expect((await request(http()).get('/api/auth/me').set(as(ana.token))).status).toBe(401)
      expect((await request(http()).post('/api/auth/login').send({ email: 'ana@example.com', password: PASSWORD })).status).toBe(401)
      // The e-mail is free again.
      expect((await request(http()).post('/api/auth/register').send({ email: 'ana@example.com', password: PASSWORD })).status).toBe(201)
    })

    it('hands over the purchases, and keeps of them only the order number', async () => {
      const { token, id } = await signUp()
      await buy(id, 'by-email', 'Ana@example.com', false)
      await buy(id, 'by-code', 'outro@example.com', true)
      await buy(id, 'someone-else', 'bia@example.com', false)

      const { body } = await request(http()).get('/api/account/data').set(as(token))
      expect(body.purchases.map((p: { orderId: string }) => p.orderId).sort()).toEqual(['by-code', 'by-email'])

      expect((await remove(token, { password: PASSWORD })).status).toBe(204)
      const sales = await ctx.prisma.courseSale.findMany({ orderBy: { orderId: 'asc' }, select: { orderId: true, email: true, codeId: true } })
      expect(sales.map(({ orderId, email }) => [orderId, email])).toEqual([['by-code', null], ['by-email', null], ['someone-else', 'bia@example.com']])
      expect(sales.every((sale) => sale.codeId)).toBe(true)
    })

    it('refuses a wrong or missing password and keeps everything', async () => {
      const { token, id } = await signUp()
      const wrong = await remove(token, { password: 'outra-senha' })
      expect(wrong.status).toBe(403)
      expect(wrong.body).toMatchObject({ code: 'WRONG_PASSWORD' })
      expect((await remove(token)).status).toBe(403)
      expect(await ctx.prisma.user.count({ where: { id } })).toBe(1)
    })

    it('lets a guest go without a password', async () => {
      const { token, id } = await guest()
      expect((await remove(token)).status).toBe(204)
      expect(await ctx.prisma.user.count({ where: { id } })).toBe(0)
    })

    it('refuses an administrator', async () => {
      const { id } = await signUp()
      await ctx.prisma.user.update({ where: { id }, data: { role: 'ADMIN' } })
      const login = await request(http()).post('/api/auth/login').send({ email: 'ana@example.com', password: PASSWORD })
      const res = await remove(login.body.token, { password: PASSWORD })
      expect(res.status).toBe(409)
      expect(res.body).toMatchObject({ code: 'ACCOUNT_NOT_DELETABLE' })
    })
  })

  describe('daily cleanup', () => {
    const forget = () => app.get(RetentionService).forget()

    it('deletes the guest nobody can open any more, and only that one', async () => {
      const idle = await guest()
      const active = await guest()
      const old = await signUp()
      await studyEverything(idle.id)
      await ctx.prisma.user.update({ where: { id: idle.id }, data: { createdAt: daysAgo(60), guestSeenAt: daysAgo(31), password: 'from when guests had one' } })
      await ctx.prisma.user.update({ where: { id: active.id }, data: { createdAt: daysAgo(60), guestSeenAt: daysAgo(29) } })
      await ctx.prisma.user.update({ where: { id: old.id }, data: { createdAt: daysAgo(400) } })

      expect(await forget()).toMatchObject({ guests: 1 })

      expect(await ctx.prisma.user.count({ where: { id: idle.id } })).toBe(0)
      expect(Object.values(await rowsOf(idle.id)).every((n) => n === 0)).toBe(true)
      expect(await ctx.prisma.courseRequest.count()).toBe(0)
      expect(await ctx.prisma.user.count({ where: { id: { in: [active.id, old.id] } } })).toBe(2)
    })

    it('counts from the creation when the guest has no last visit', async () => {
      const { id } = await guest()
      await ctx.prisma.user.update({ where: { id }, data: { createdAt: daysAgo(31), guestSeenAt: null } })
      expect(await forget()).toMatchObject({ guests: 1 })
    })

    it('goes through more guests than one batch holds', async () => {
      await ctx.prisma.user.createMany({ data: Array.from({ length: 120 }, (_, i) => ({ email: `visitante-${i}@visitante.invalid`, guestSeenAt: daysAgo(40) })) })
      expect(await forget()).toMatchObject({ guests: 120 })
    })

    it('forgets old password links, reminder records, errors and the secrets of past days', async () => {
      const { id } = await signUp()
      const link = (tokenHash: string, createdAt: Date) => ({ userId: id, tokenHash, expiresAt: createdAt, createdAt })
      await ctx.prisma.passwordResetToken.createMany({ data: [link('old', daysAgo(8)), link('new', daysAgo(6))] })
      await ctx.prisma.studyReminderSent.createMany({ data: [{ userId: id, day: '2026-01-01', createdAt: daysAgo(91) }, { userId: id, day: '2026-01-02', createdAt: daysAgo(89) }] })
      await ctx.prisma.visitorSalt.createMany({ data: [{ day: '2020-01-01', salt: 'a' }, { day: '2999-01-01', salt: 'b' }] })
      const error = (fingerprint: string, lastSeenAt: Date) => ({ fingerprint, origin: 'api', place: 'x', kind: 'Error', message: 'x', firstSeenAt: daysAgo(200), lastSeenAt })
      await ctx.prisma.appError.createMany({ data: [error('old', daysAgo(91)), error('recent', daysAgo(89))] })

      expect(await forget()).toEqual({ guests: 0, passwordLinks: 1, reminderRecords: 1, buyerEmails: 0, visitorSalts: 1, assistantQuestions: 0, appErrors: 1 })

      expect((await ctx.prisma.passwordResetToken.findMany()).map((t) => t.tokenHash)).toEqual(['new'])
      expect((await ctx.prisma.appError.findMany()).map((e) => e.fingerprint)).toEqual(['recent'])
      expect((await ctx.prisma.visitorSalt.findMany()).map((s) => s.day)).toEqual(['2999-01-01'])
    })

    it('runs by the clock only with its own switch on', async () => {
      const { id } = await guest()
      await ctx.prisma.user.update({ where: { id }, data: { guestSeenAt: daysAgo(31) } })
      const before = { cleanup: process.env.DATA_CLEANUP_ENABLED, reminders: process.env.STUDY_REMINDERS_ENABLED }
      try {
        delete process.env.DATA_CLEANUP_ENABLED
        process.env.STUDY_REMINDERS_ENABLED = 'true'
        await app.get(RetentionScheduler).run()
        expect(await ctx.prisma.user.count({ where: { id } })).toBe(1)

        process.env.DATA_CLEANUP_ENABLED = 'true'
        await app.get(RetentionScheduler).run()
        expect(await ctx.prisma.user.count({ where: { id } })).toBe(0)
      } finally {
        for (const [name, value] of [['DATA_CLEANUP_ENABLED', before.cleanup], ['STUDY_REMINDERS_ENABLED', before.reminders]] as const) {
          if (value === undefined) delete process.env[name]
          else process.env[name] = value
        }
      }
    })
  })

  describe('session renewal', () => {
    it("moves the guest's last visit, and signing up ends the count", async () => {
      const { token, id } = await guest()
      await ctx.prisma.user.update({ where: { id }, data: { guestSeenAt: daysAgo(10) } })

      expect((await request(http()).post('/api/auth/renew').set(as(token))).status).toBe(200)
      const seen = await ctx.prisma.user.findUniqueOrThrow({ where: { id } })
      expect(Date.now() - seen.guestSeenAt!.getTime()).toBeLessThan(60_000)

      await request(http()).post('/api/auth/register').set(as(token)).send({ email: 'ana@example.com', password: PASSWORD })
      expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id } })).guestSeenAt).toBeNull()
    })

    it('does not bring back a session killed while it was being renewed', async () => {
      const { id } = await signUp()
      // The guard let version 0 in; the password was reset before the new token was signed.
      await ctx.prisma.user.update({ where: { id }, data: { sessionVersion: 1 } })
      const { token } = await app.get(AuthService).renew(id, 0)
      expect((await request(http()).get('/api/auth/me').set(as(token))).status).toBe(401)
    })
  })
})
