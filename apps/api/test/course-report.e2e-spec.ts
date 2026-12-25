import request from 'supertest'
import { IngestStudy } from '@chess-openings/domain'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const COURSE = 'defesa-do-professor'
const PGN = ['Um', 'Dois']
  .map((title) => `[Event "${title}"]\n[StudyName "Defesa do Professor"]\n[ChapterName "${title}"]\n[Orientation "black"]\n\n1. e4 c5 2. Nf3 d6 {Plano: jogar ...a6.} *\n`)
  .join('\n')

describe('Course report (e2e)', () => {
  let ctx: TestContext
  let admin: string
  let student: string

  const http = () => request(ctx.app.getHttpServer())
  const get = (path: string, token = admin) => http().get(path).set('Authorization', `Bearer ${token}`)
  const report = (month: string) => get(`/api/admin/courses/${COURSE}/report?month=${month}`)
  const ingest = (pgn: string) =>
    new IngestStudy(new PgnParserService(), { getEvaluationsBatch: async () => ({}) }, { generateExplanationsBatch: async () => ({}) }, ctx.app.get(PrismaContentRepository)).execute(pgn, {
      useAuthorComments: true,
      authored: true,
    })
  const signIn = async (email: string, role: 'ADMIN' | 'STUDENT') => {
    await http().post('/api/auth/register').send({ email, password: 'securepass123' }).expect(201)
    await ctx.prisma.user.update({ where: { email }, data: { role } })
    return (await http().post('/api/auth/login').send({ email, password: 'securepass123' })).body.token as string
  }

  beforeAll(async () => {
    ctx = await createTestApp()
    await resetDatabase(ctx.prisma)
    await ingest(PGN)
    admin = await signIn('dono@escola.com.br', 'ADMIN')
    student = await signIn('curioso@escola.com.br', 'STUDENT')

    const lessons = await ctx.prisma.lesson.findMany({ orderBy: { order: 'asc' }, include: { exercises: { where: { type: 'PRACTICE', cardKind: null } } } })
    // On the last evening of December in Brasília, already January in UTC.
    const at = new Date('2027-01-01T02:00:00Z')
    // Six saw the course page and one of them touched Buy twice.
    for (const [type, visitor, place] of [...[0, 1, 2, 3, 4, 5].map((i) => ['COURSE_VIEW', `v${i}`, null] as const), ['BUY_CLICK', 'v0', 'fim'], ['BUY_CLICK', 'v0', 'curso']] as const) {
      await ctx.prisma.productEvent.create({ data: { type, day: '2026-12-31', key: `${type}-${visitor}-${place}`, visitor, course: COURSE, place, createdAt: at } })
    }
    for (let i = 0; i < 6; i++) {
      const user = await ctx.prisma.user.create({ data: { email: `aluno${i}@escola.com.br` } })
      await ctx.prisma.productEvent.create({ data: { type: 'LESSON_START', day: '2026-12-31', key: `start-${i}`, userId: user.id, lessonId: lessons[0].id, createdAt: at } })
      if (i < 5) {
        await ctx.prisma.practiceSubmission.create({ data: { userId: user.id, attemptId: `a${i}`, exerciseId: lessons[0].exercises[0].id, quality: 5, xpEarned: 10, createdAt: at } })
      }
      if (i < 2) {
        await ctx.prisma.productEvent.create({ data: { type: 'LESSON_START', day: '2026-12-31', key: `next-${i}`, userId: user.id, lessonId: lessons[1].id, createdAt: at } })
        await ctx.prisma.courseSale.create({ data: { platform: 'HOTMART', orderId: `HP${i}`, productId: '1', course: COURSE, status: i ? 'REVERSED' : 'APPROVED', createdAt: at } })
        await ctx.prisma.courseAccess.create({ data: { userId: user.id, course: COURSE, source: i ? 'ADMIN' : 'CODE', grantedAt: at } })
      }
    }
  }, 60_000)

  afterAll(() => ctx.app.close())

  it('tells the month of the course, without telling who', async () => {
    const { body } = await report('2026-12').expect(200)
    expect(body).toEqual({
      name: 'Defesa do Professor',
      sales: 2,
      refunds: 1,
      kept: 1,
      viewers: 6,
      buyers: null,
      redemptions: 1,
      students: 6,
      lessonsDone: 5,
      lessons: [
        { title: 'Um', started: 6, completed: 5 },
        { title: 'Dois', started: null, completed: null },
      ],
      files: [{ slug: COURSE, name: 'Defesa do Professor' }],
    })
    expect(JSON.stringify(body)).not.toContain('@')
  })

  it('a month ends at midnight in Brasília', async () => {
    const { body } = await report('2027-01').expect(200)
    expect(body).toMatchObject({ sales: 0, redemptions: 0, students: 0, lessonsDone: 0 })
  })

  it('refuses a month that is not one, and a course that does not exist', async () => {
    await report('2026-13').expect(400)
    await report('').expect(400)
    await get('/api/admin/courses/nenhum/report?month=2026-12').expect(404)
    await get('/api/admin/courses/pgn/nenhum').expect(404)
  })

  it('hands over the course as a PGN that imports back the same', async () => {
    const { pgn } = (await get(`/api/admin/courses/pgn/${COURSE}`).expect(200)).body
    expect(pgn).toContain('{Plano: jogar ...a6.}')
    const outline = () => ctx.prisma.lesson.findMany({
      orderBy: { order: 'asc' },
      select: { title: true, sourceKey: true, exercises: { orderBy: { id: 'asc' }, select: { type: true, moves: { orderBy: { id: 'asc' }, select: { san: true, coachInsights: true } } } } },
    })
    const before = await outline()
    await ingest(pgn)
    expect(await outline()).toEqual(before)
  })

  it('only for admins', async () => {
    await get(`/api/admin/courses/${COURSE}/report?month=2026-12`, student).expect(403)
    await get(`/api/admin/courses/pgn/${COURSE}`, student).expect(403)
  })
})
