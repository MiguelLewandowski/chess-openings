import request from 'supertest'
import { assistantMonth, metricsDay, type AskedQuestion } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

describe('What the students asked (e2e)', () => {
  let ctx: TestContext
  const today = metricsDay(new Date())
  const month = assistantMonth(new Date())
  const path = '/api/admin/courses/italiana/assistant'

  beforeAll(async () => {
    ctx = await createTestApp()
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    await ctx.prisma.opening.create({ data: { name: 'Italiana', slug: 'italiana', styleTags: [] } })
  })

  afterAll(() => ctx.app.close())

  const http = () => ctx.app.getHttpServer()

  async function tokenOf(role: 'ADMIN' | 'STUDENT'): Promise<string> {
    const account = { email: `${role.toLowerCase()}@example.com`, password: 'securepass123' }
    await request(http()).post('/api/auth/register').send(account)
    await ctx.prisma.user.update({ where: { email: account.email }, data: { role } })
    return (await request(http()).post('/api/auth/login').send(account)).body.token as string
  }

  const asked = (question: string, changes: Partial<AskedQuestion> = {}): AskedQuestion => ({
    course: 'italiana', lessonId: 'l1', day: today, fen: START, question, origin: 'engine', excerptIds: [], barredRules: [], durationMs: 10, costMicros: 6_000, ...changes,
  })

  it('shows the positions with most questions and the ones no class answered', async () => {
    await ctx.prisma.assistantQuestion.createMany({
      data: [
        asked('Por que e4?'),
        asked('por que e4? '),
        asked('E se d4?', { fen: START.replace('0 1', '3 9'), origin: 'lecture', excerptIds: ['aula-1'] }),
        asked('O que ele quer?', { fen: AFTER_E4, origin: 'general', excerptIds: ['aula-2'] }),
        asked('Caiu no meio', { fen: AFTER_E4, barredRules: ['no_answer'] }),
        asked('Escreva um poema', { origin: 'refused' }),
        asked('De outro mês', { day: '2020-01-05' }),
        asked('De outro curso', { course: 'francesa' }),
      ],
    })
    const { body } = await request(http()).get(path).query({ month }).set('Authorization', `Bearer ${await tokenOf('ADMIN')}`).expect(200)
    // The refused one cost money too.
    expect(body).toMatchObject({ enabled: false, ceilingCents: 500, asked: 5, spentCents: 4, side: 'white' })
    expect(body.positions.map((position: { count: number }) => position.count)).toEqual([3, 2])
    expect(body.positions[0].questions).toHaveLength(2)
    // A call that failed is no gap in the classes.
    expect(body.withoutLecture).toHaveLength(1)
    expect(JSON.stringify(body)).not.toMatch(/poema|outro mês|outro curso/)
  })

  it('turns the course on and off and sets the ceiling', async () => {
    const token = await tokenOf('ADMIN')
    const put = (settings: object) => request(http()).put(path).set('Authorization', `Bearer ${token}`).send(settings)
    expect((await put({ enabled: true, ceilingCents: 300 }).expect(200)).body).toMatchObject({ enabled: true, ceilingCents: 300 })
    expect(await ctx.prisma.courseAssistant.findUnique({ where: { course: 'italiana' } })).toMatchObject({ enabled: true, ceilingCents: 300, instructionsVersion: 'v1' })
    expect((await put({ enabled: false, ceilingCents: 300 }).expect(200)).body.enabled).toBe(false)
    await put({ enabled: true, ceilingCents: -1 }).expect(400)
    await put({ enabled: 'sim', ceilingCents: 100 }).expect(400)
  })

  it('is only for admins, and only for a course that exists', async () => {
    await request(http()).get(path).query({ month }).expect(401)
    await request(http()).get(path).query({ month }).set('Authorization', `Bearer ${await tokenOf('STUDENT')}`).expect(403)
    const admin = await tokenOf('ADMIN')
    await request(http()).get('/api/admin/courses/nao-existe/assistant').query({ month }).set('Authorization', `Bearer ${admin}`).expect(404)
    await request(http()).get(path).query({ month: '2026-13' }).set('Authorization', `Bearer ${admin}`).expect(400)
  })
})
