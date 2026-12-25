import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { DevMailer, MAILER } from '../src/infrastructure/services/mailer'
import { RemindersService } from '../src/modules/reminders/reminders.service'

const DAY_MS = 24 * 60 * 60 * 1000

const tokenFrom = (text: string): string => {
  const match = /\/lembretes\/descadastrar\?token=([^\s]+)/.exec(text)
  if (!match) throw new Error(`No unsubscribe link in: ${text}`)
  return decodeURIComponent(match[1])
}

describe('Study reminders (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let mailer: DevMailer
  let reminders: RemindersService
  let exerciseId: string

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
    mailer = app.get<DevMailer>(MAILER)
    reminders = app.get(RemindersService)
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    mailer.outbox.length = 0
    const opening = await ctx.prisma.opening.create({
      data: {
        name: 'Abertura Italiana',
        slug: 'abertura-italiana',
        styleTags: [],
        lessons: { create: { title: 'Giuoco Piano', order: 1, exercises: { create: [{ title: 'Practice 1' }] } } },
      },
      include: { lessons: { include: { exercises: true } } },
    })
    exerciseId = opening.lessons[0].exercises[0].id
  })

  afterAll(() => app.close())

  const http = () => app.getHttpServer()

  // An account that studied yesterday and has one review due now: day 1 of the cadence.
  async function studentWithDueReview(email = 'ana@example.com') {
    const res = await request(http()).post('/api/auth/register').send({ email, password: 'securepass123', name: 'Ana' })
    const userId = res.body.user.id as string
    await ctx.prisma.user.update({ where: { id: userId }, data: { lastStudyDate: new Date(Date.now() - DAY_MS), studyReminders: true } })
    await ctx.prisma.userProgress.create({ data: { userId, exerciseId, nextReview: new Date(Date.now() - 60_000) } })
    return { userId, token: res.body.token as string }
  }

  it('mails a student with a due review once a day, with the one-click unsubscribe headers', async () => {
    await studentWithDueReview()

    const first = await reminders.sendDue()
    const second = await reminders.sendDue()

    expect(first).toEqual({ sent: 1, failed: 0 })
    expect(second).toEqual({ sent: 0, failed: 0 })
    expect(mailer.outbox).toHaveLength(1)
    const [mail] = mailer.outbox
    expect(mail).toMatchObject({ to: 'ana@example.com', subject: '1 cartão esperando por você' })
    expect(mail.text).toContain('Abertura Italiana')
    expect(mail.html).toContain('/painel')
    expect(mail.headers?.['List-Unsubscribe']).toMatch(/^<http:\/\/localhost:3000\/lembretes\/descadastrar\/one-click\?token=.+>$/)
    expect(mail.headers?.['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
  })

  it('counts what the queue counts: a Critical card alone sends nothing, and never adds to the total', async () => {
    const { userId } = await studentWithDueReview()
    const { lessonId } = await ctx.prisma.exercise.findUniqueOrThrow({ where: { id: exerciseId } })
    const critical = await ctx.prisma.exercise.create({ data: { title: 'Crítica: após 1...e5', type: 'PRACTICE', cardKind: 'CRITICAL', lessonId } })
    await ctx.prisma.userProgress.create({ data: { userId, exerciseId: critical.id, nextReview: new Date(Date.now() - 60_000) } })

    await reminders.sendDue()
    expect(mailer.outbox.map((mail) => mail.subject)).toEqual(['1 cartão esperando por você'])

    await ctx.prisma.studyReminderSent.deleteMany()
    await ctx.prisma.userProgress.deleteMany({ where: { exerciseId } })
    mailer.outbox.length = 0
    await reminders.sendDue()
    expect(mailer.outbox).toHaveLength(0)
  })

  it('leaves out the reviews of a paid course the student cannot open', async () => {
    await studentWithDueReview()
    await ctx.prisma.opening.updateMany({ data: { accessMode: 'PAID', freeLessonCount: 0 } })
    expect(await reminders.sendDue()).toEqual({ sent: 0, failed: 0 })

    await ctx.prisma.opening.updateMany({ data: { accessMode: 'FREE' } })
    expect(await reminders.sendDue()).toEqual({ sent: 1, failed: 0 })
  })

  describe('with moves chosen outside any course', () => {
    const chooseMove = async (userId: string) => {
      const { token } = (await request(http()).post('/api/auth/login').send({ email: 'ana@example.com', password: 'securepass123' })).body
      await request(http()).post('/api/repertoire/moves').set({ Authorization: `Bearer ${token}` }).send({ color: 'black', line: ['d4'], move: 'd5', source: 'OWN' }).expect(200)
      await ctx.prisma.repertoireMove.updateMany({ where: { userId }, data: { nextReview: new Date(Date.now() - 60_000) } })
    }

    it('counts them with the cards, and alone they are reason enough', async () => {
      const { userId } = await studentWithDueReview()
      await chooseMove(userId)
      await reminders.sendDue()
      expect(mailer.outbox.map((mail) => mail.subject)).toEqual(['2 cartões esperando por você'])

      await ctx.prisma.studyReminderSent.deleteMany()
      await ctx.prisma.userProgress.updateMany({ data: { nextReview: new Date(Date.now() + DAY_MS) } })
      await reminders.sendDue()
      expect(mailer.outbox[1].subject).toBe('1 cartão esperando por você')
      expect(mailer.outbox[1].text).toContain('1 lance do seu repertório')
    })

    it('stays silent when no course ever told the language to write in', async () => {
      const { userId } = await studentWithDueReview()
      await chooseMove(userId)
      await ctx.prisma.userProgress.deleteMany()
      expect(await reminders.sendDue()).toEqual({ sent: 0, failed: 0 })
    })
  })

  it('sends nothing to a new account until the student asks for it', async () => {
    const { userId, token } = await studentWithDueReview()
    await ctx.prisma.user.update({ where: { id: userId }, data: { studyReminders: false } })
    expect(await reminders.sendDue()).toEqual({ sent: 0, failed: 0 })

    await request(http()).put('/api/reminders/preference').set({ Authorization: `Bearer ${token}` }).send({ enabled: true })
    expect(await reminders.sendDue()).toEqual({ sent: 1, failed: 0 })
  })

  it('never mails a guest account', async () => {
    const guest = await request(http()).post('/api/auth/guest')
    await ctx.prisma.user.update({ where: { id: guest.body.user.id }, data: { lastStudyDate: new Date(Date.now() - DAY_MS), studyReminders: true } })
    await ctx.prisma.userProgress.create({ data: { userId: guest.body.user.id, exerciseId, nextReview: new Date(Date.now() - 60_000) } })

    await reminders.sendDue()
    expect(mailer.outbox).toHaveLength(0)
  })

  describe('unsubscribe link', () => {
    it('turns the reminders off without login, and the next run skips the student', async () => {
      const { userId } = await studentWithDueReview()
      await reminders.sendDue()
      const token = tokenFrom(mailer.outbox[0].text)

      const res = await request(http()).post('/api/reminders/unsubscribe').send({ token })
      expect(res.status).toBe(204)
      expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id: userId } })).studyReminders).toBe(false)

      await ctx.prisma.studyReminderSent.deleteMany()
      mailer.outbox.length = 0
      await reminders.sendDue()
      expect(mailer.outbox).toHaveLength(0)
    })

    it('cannot turn them back on with the link: only the profile, logged in, can', async () => {
      const { userId } = await studentWithDueReview()
      await reminders.sendDue()
      const token = tokenFrom(mailer.outbox[0].text)

      await request(http()).post('/api/reminders/unsubscribe').send({ token })
      const res = await request(http()).post('/api/reminders/resubscribe').send({ token })

      expect(res.status).toBe(404)
      expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id: userId } })).studyReminders).toBe(false)
    })

    it('is idempotent: the same link twice still answers 204', async () => {
      await studentWithDueReview()
      await reminders.sendDue()
      const token = tokenFrom(mailer.outbox[0].text)

      const first = await request(http()).post('/api/reminders/unsubscribe').send({ token })
      const second = await request(http()).post('/api/reminders/unsubscribe').send({ token })
      expect([first.status, second.status]).toEqual([204, 204])
    })

    it('refuses a forged token', async () => {
      const { userId } = await studentWithDueReview()
      const res = await request(http()).post('/api/reminders/unsubscribe').send({ token: `${userId}.forged` })

      expect(res.status).toBe(400)
      expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id: userId } })).studyReminders).toBe(true)
    })

    it('refuses a request without a token', async () => {
      const res = await request(http()).post('/api/reminders/unsubscribe').send({})
      expect(res.status).toBe(400)
    })
  })

  describe('the question after the first lesson', () => {
    const switchBefore = process.env.STUDY_REMINDERS_ENABLED
    beforeEach(() => {
      process.env.STUDY_REMINDERS_ENABLED = 'true'
    })
    afterEach(() => {
      if (switchBefore === undefined) delete process.env.STUDY_REMINDERS_ENABLED
      else process.env.STUDY_REMINDERS_ENABLED = switchBefore
    })

    const preference = async (token: string) => (await request(http()).get('/api/reminders/preference').set({ Authorization: `Bearer ${token}` })).body
    const signUp = async () => (await request(http()).post('/api/auth/register').send({ email: 'ana@example.com', password: 'securepass123' })).body.token as string

    it.each([true, false])('a new account starts off and is asked once; the answer %s is kept', async (enabled) => {
      const token = await signUp()
      expect(await preference(token)).toEqual({ enabled: false, ask: true })

      await request(http()).put('/api/reminders/preference').set({ Authorization: `Bearer ${token}` }).send({ enabled })
      expect(await preference(token)).toEqual({ enabled, ask: false })
    })

    it('is not asked of a guest, who has no e-mail, nor where the reminder does not run', async () => {
      const guest = await request(http()).post('/api/auth/guest')
      expect((await preference(guest.body.token)).ask).toBe(false)

      const token = await signUp()
      delete process.env.STUDY_REMINDERS_ENABLED
      expect((await preference(token)).ask).toBe(false)
    })
  })

  describe('preference in the profile', () => {
    it('reads and switches the preference of the signed-in student', async () => {
      const { token } = await studentWithDueReview()
      const auth = { Authorization: `Bearer ${token}` }

      const before = await request(http()).get('/api/reminders/preference').set(auth)
      const off = await request(http()).put('/api/reminders/preference').set(auth).send({ enabled: false })
      const after = await request(http()).get('/api/reminders/preference').set(auth)

      expect(before.body).toEqual({ enabled: true, ask: false })
      expect(off.body).toEqual({ enabled: false, ask: false })
      expect(after.body).toEqual({ enabled: false, ask: false })
    })

    it('requires login', async () => {
      const res = await request(http()).get('/api/reminders/preference')
      expect(res.status).toBe(401)
    })
  })
})
