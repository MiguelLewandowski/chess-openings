import { readFileSync } from 'fs'
import { resolve } from 'path'
import request from 'supertest'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { DevMailer, MAILER } from '../src/infrastructure/services/mailer'

const MIGRATION = resolve(__dirname, '../../../prisma/migrations/20261224090000_email_em_minusculas/migration.sql')
const PASSWORD = 'securepass123'

describe('One spelling per e-mail (e2e)', () => {
  let ctx: TestContext

  beforeAll(async () => {
    ctx = await createTestApp()
  })

  beforeEach(() => resetDatabase(ctx.prisma))

  afterAll(() => ctx.app.close())

  const post = (path: string, body: Record<string, unknown>) => request(ctx.app.getHttpServer()).post(`/api/auth/${path}`).send(body)

  it('opens one account for an address, however it is typed, and signs in to it either way', async () => {
    const created = await post('register', { email: ' Ana@Example.com ', password: PASSWORD }).expect(201)
    expect(created.body.user.email).toBe('ana@example.com')

    await post('register', { email: 'ANA@example.com', password: PASSWORD }).expect(409)
    for (const email of ['ana@example.com', 'Ana@example.com', 'ana@example.com ']) {
      const login = await post('login', { email, password: PASSWORD }).expect(200)
      expect(login.body.user.id).toBe(created.body.user.id)
    }
    expect(await ctx.prisma.user.count()).toBe(1)
  })

  it('turns a guest into the account of an address typed with capitals', async () => {
    const guest = await post('guest', {})
    const res = await request(ctx.app.getHttpServer())
      .post('/api/auth/register')
      .set('Authorization', `Bearer ${guest.body.token}`)
      .send({ email: 'Ana@Example.com', password: PASSWORD })
    expect(res.body.user).toMatchObject({ id: guest.body.user.id, email: 'ana@example.com' })
  })

  it('mails the reset link to an address typed with capitals', async () => {
    const mailer = ctx.app.get<DevMailer>(MAILER)
    mailer.outbox.length = 0
    await post('register', { email: 'ana@example.com', password: PASSWORD })
    await post('forgot-password', { email: 'ANA@example.com' }).expect(202)
    for (let i = 0; i < 50 && mailer.outbox.length === 0; i++) await new Promise((r) => setTimeout(r, 20))
    expect(mailer.outbox.map((mail) => mail.to)).toEqual(['ana@example.com'])
  })

  it('still refuses what is not an e-mail', async () => {
    await post('login', { email: 42, password: PASSWORD }).expect(400)
    await post('register', { email: 'ana', password: PASSWORD }).expect(400)
  })

  describe('the migration', () => {
    const run = async () => {
      const statements = readFileSync(MIGRATION, 'utf8').replace(/^--.*$/gm, '').split(/;\s*$/m).map((s) => s.trim()).filter(Boolean)
      for (const sql of statements) await ctx.prisma.$executeRawUnsafe(sql)
    }
    const add = (email: string, day: string) => ctx.prisma.user.create({ data: { email, createdAt: new Date(day), xp: 10, studyReminders: true } })

    it('keeps the address on the oldest account and every other account whole, under a suffix', async () => {
      const second = await add('ana@example.com', '2026-12-10')
      const first = await add('Ana@Example.com', '2026-12-01')
      const third = await add(' ANA@example.com', '2026-12-20')
      const alone = await add('Bia@Example.com', '2026-12-05')
      const untouched = await add('caio@example.com', '2026-12-05')

      await run()
      await run()

      const rows = await ctx.prisma.user.findMany({ select: { id: true, email: true, xp: true, studyReminders: true } })
      const byId = new Map(rows.map((row) => [row.id, row]))
      expect(rows).toHaveLength(5)
      expect(rows.every((row) => row.xp === 10)).toBe(true)
      expect(byId.get(first.id)).toMatchObject({ email: 'ana@example.com', studyReminders: true })
      expect(byId.get(second.id)).toMatchObject({ email: `ana@example.com.duplicada-${second.id}.invalid`, studyReminders: false })
      expect(byId.get(third.id)).toMatchObject({ email: `ana@example.com.duplicada-${third.id}.invalid`, studyReminders: false })
      expect(byId.get(alone.id)?.email).toBe('bia@example.com')
      expect(byId.get(untouched.id)?.email).toBe('caio@example.com')
    })
  })
})
