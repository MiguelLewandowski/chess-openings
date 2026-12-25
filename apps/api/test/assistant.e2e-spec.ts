import request from 'supertest'
import { metricsDay, type AssistantAssignment, type AssistantDraft } from '@chess-openings/domain'
import { ClaudeAssistantService } from '../src/infrastructure/assistant/claude-assistant.service'
import { PrismaAssistantUsageRepository } from '../src/infrastructure/repositories/prisma-assistant-usage.repository'
import { PrismaDataRetentionRepository } from '../src/infrastructure/repositories/prisma-data-retention.repository'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
const DRAFT: AssistantDraft = { refusal: 'none', answer: 'O motor prefere Nf3, que ataca o peão de e5.', moves: ['Nf3'], sources: [], origin: 'engine' }

describe('Course assistant (e2e)', () => {
  let ctx: TestContext
  let assignments: AssistantAssignment[]
  const keyBefore = process.env.ANTHROPIC_API_KEY
  const today = metricsDay(new Date())

  beforeAll(async () => {
    // Never the real one: no test pays for an answer.
    const writer = {
      write: async (assignment: AssistantAssignment) => {
        assignments.push(assignment)
        return { draft: DRAFT, costMicros: 9000 }
      },
    }
    ctx = await createTestApp((builder) => builder.overrideProvider(ClaudeAssistantService).useValue(writer))
  })

  beforeEach(async () => {
    process.env.ANTHROPIC_API_KEY = 'not-a-key'
    assignments = []
    await resetDatabase(ctx.prisma)
  })

  afterAll(async () => {
    if (keyBefore === undefined) delete process.env.ANTHROPIC_API_KEY
    else process.env.ANTHROPIC_API_KEY = keyBefore
    await ctx.app.close()
  })

  const http = () => ctx.app.getHttpServer()

  async function signUp(email = 'ana@example.com') {
    const { body } = await request(http()).post('/api/auth/register').send({ email, password: 'securepass123', name: 'Ana Secreta' })
    return { token: body.token as string, id: (await ctx.prisma.user.findUniqueOrThrow({ where: { email } })).id }
  }

  async function createCourse({ enabled = true, accessMode = 'FREE' as 'FREE' | 'PAID', ceilingCents = 500 } = {}) {
    const course = await ctx.prisma.opening.create({
      data: {
        name: 'Italiana',
        slug: 'italiana',
        styleTags: [],
        accessMode,
        freeLessonCount: 1,
        lessons: { create: [1, 2].map((order) => ({ title: `Lição ${order}`, order, exercises: { create: { title: 'Prática', type: 'PRACTICE' as const } } })) },
      },
      include: { lessons: { orderBy: { order: 'asc' }, include: { exercises: true } } },
    })
    await ctx.prisma.courseAssistant.create({ data: { course: 'italiana', enabled, ceilingCents } })
    const [free, second] = course.lessons.map((lesson) => ({ lessonId: lesson.id, exerciseId: lesson.exercises[0].id }))
    return { free, second }
  }

  const ask = (token: string, exerciseId: string, over: object = {}) =>
    request(http())
      .post('/api/assistant/ask')
      .set('Authorization', `Bearer ${token}`)
      .send({ exerciseId, moves: ['e4', 'e5'], question: 'por que Nf3?', language: 'pt', ...over })
      .buffer(true)
      .parse((res, done) => {
        let text = ''
        res.on('data', (chunk: Buffer) => (text += chunk.toString('utf8')))
        res.on('end', () => done(null, text))
      })
  const linesOf = (body: unknown) => String(body).trim().split('\n').map((line) => JSON.parse(line))
  const lessonFor = (token: string, lessonId: string) => request(http()).get(`/api/lessons/${lessonId}`).set('Authorization', `Bearer ${token}`)

  it('does not exist without the key', async () => {
    delete process.env.ANTHROPIC_API_KEY
    const { free } = await createCourse()
    const { token } = await signUp()
    expect((await ask(token, free.exerciseId)).status).toBe(404)
  })

  it('asks for a session', async () => {
    const { free } = await createCourse()
    expect((await request(http()).post('/api/assistant/ask').send({ exerciseId: free.exerciseId, moves: [], question: 'x', language: 'pt' })).status).toBe(401)
  })

  it('is born off in every course', async () => {
    const { free } = await createCourse()
    await ctx.prisma.courseAssistant.deleteMany()
    await ctx.prisma.courseAssistant.create({ data: { course: 'italiana' } })
    const { token } = await signUp()
    expect((await ask(token, free.exerciseId)).status).toBe(404)
    expect(assignments).toEqual([])
  })

  it('leaves the lesson exactly as it was while it is off', async () => {
    const { free } = await createCourse({ enabled: false })
    const { token } = await signUp()
    const off = (await lessonFor(token, free.lessonId).expect(200)).body
    expect(off).not.toHaveProperty('assistant')
    delete process.env.ANTHROPIC_API_KEY
    await ctx.prisma.courseAssistant.updateMany({ data: { enabled: true } })
    expect((await lessonFor(token, free.lessonId).expect(200)).body).toEqual(off)
    process.env.ANTHROPIC_API_KEY = 'test'
    expect((await lessonFor(token, free.lessonId).expect(200)).body).toEqual({ ...off, assistant: true })
  })

  it('answers with what the engine knows first, and then the text', async () => {
    const { free } = await createCourse()
    await ctx.prisma.lessonEngineNote.create({ data: { position: AFTER_E5.split(' ').slice(0, 4).join(' '), lines: [{ san: ['Nf3', 'Nc6', 'Bb5'], cp: 30, mate: null }] } })
    const { token, id } = await signUp()

    const res = await ask(token, free.exerciseId)

    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('application/x-ndjson')
    const [preview, reply] = linesOf(res.body)
    expect(preview).toMatchObject({ type: 'preview', text: '2.Nf3 está entre os melhores para o motor.', arrow: { from: 'g1', to: 'f3' } })
    expect(reply).toMatchObject({ type: 'answer', answer: { text: DRAFT.answer, origin: 'engine', quick: false, author: 'model', source: null, line: { san: ['Nf3', 'Nc6', 'Bb5'] } } })
    // Neither the provider nor the report knows who asked.
    const [stored] = await ctx.prisma.assistantQuestion.findMany()
    expect(stored).toMatchObject({ course: 'italiana', lessonId: free.lessonId, day: today, question: 'por que Nf3?', origin: 'engine', costMicros: 9000 })
    for (const secret of [id, 'Ana', 'ana@example.com']) expect(JSON.stringify([assignments, stored])).not.toContain(secret)
  })

  it("measures with the lesson's own moves when the notebook has nothing", async () => {
    const { free } = await createCourse()
    const alternatives = { also: [{ san: 'd4', share: 0.3 }], miss: [{ san: 'f3', share: 0.1, loss: 1.2, line: ['e5', 'Bc4'] }] }
    await ctx.prisma.move.create({ data: { exerciseId: free.exerciseId, san: 'e4', fen: AFTER_E4, absoluteCp: 30, share: 0.5, alternatives } })
    const { token } = await signUp()
    await ask(token, free.exerciseId, { moves: [], question: 'e f3?' })
    expect(assignments[0].facts).toContain('1.f3: um erro')
    expect(assignments[0].facts).toContain('Alunos nesta posição jogam: e4 50%, d4 30%, f3 10%.')
  })

  it("replays the moves itself and calls the browser's number quick", async () => {
    const { free } = await createCourse()
    const { token } = await signUp()
    expect((await ask(token, free.exerciseId, { moves: ['e4', 'e4'] })).status).toBe(400)
    const res = await ask(token, free.exerciseId, { quick: { cp: 25, san: ['Nf3', 'Nc6'] } })
    expect(linesOf(res.body)[1].answer.quick).toBe(true)
    expect((await ask(token, free.exerciseId, { quick: { cp: 99_999, san: ['Nf3'] } })).status).toBe(400)
    expect((await ask(token, free.exerciseId, { question: 'a'.repeat(301) })).status).toBe(400)
    expect((await ask(token, free.exerciseId, { question: '   ' })).status).toBe(400)
  })

  it('opens only the lessons the student can open', async () => {
    const { free, second } = await createCourse({ accessMode: 'PAID' })
    const { token, id } = await signUp()
    expect((await ask(token, free.exerciseId)).status).toBe(200)
    expect((await ask(token, second.exerciseId)).status).toBe(403)
    expect(assignments).toHaveLength(1)
    await ctx.prisma.courseAccess.create({ data: { userId: id, course: 'italiana', source: 'CODE' } })
    expect((await ask(token, second.exerciseId)).status).toBe(200)
  })

  it('disappears when the month reaches the ceiling, and comes back in the next one', async () => {
    const { free } = await createCourse({ ceilingCents: 1 })
    const { token } = await signUp()
    const spend = (day: string) => ctx.prisma.assistantQuestion.create({ data: { course: 'italiana', lessonId: free.lessonId, day, fen: START, question: 'x', origin: 'engine', durationMs: 1, costMicros: 10_000 } })
    await spend('2020-01-31')
    expect((await lessonFor(token, free.lessonId)).body.assistant).toBe(true)
    await spend(today)
    expect((await lessonFor(token, free.lessonId)).body).not.toHaveProperty('assistant')
    expect((await ask(token, free.exerciseId)).status).toBe(404)
    expect(assignments).toEqual([])
  })

  it('answers the 11th question of the day without calling the model', async () => {
    const { free } = await createCourse()
    const { token, id } = await signUp()
    await ctx.prisma.assistantUsage.create({ data: { userId: id, day: today, count: 10 } })
    const res = await ask(token, free.exerciseId)
    expect(linesOf(res.body)).toEqual([{ type: 'limit', text: 'Amanhã tem mais 10.' }])
    expect(assignments).toEqual([])
  })

  it('counts questions sent together one by one, up to the day and the month', async () => {
    const { id } = await signUp()
    const usage = ctx.app.get(PrismaAssistantUsageRepository)
    const limits = { perDay: 3, perMonth: 5 }
    const together = await Promise.all(Array.from({ length: 6 }, () => usage.consume(id, '2026-12-01', limits)))
    expect(together.filter((answer) => answer === 'allowed')).toHaveLength(3)
    expect(together.filter((answer) => answer === 'day_limit')).toHaveLength(3)
    for (const expected of ['allowed', 'allowed', 'month_limit', 'month_limit']) expect(await usage.consume(id, '2026-12-02', limits)).toBe(expected)
    expect(await usage.consume(id, '2027-01-01', limits)).toBe('allowed')
  })

  it('forgets the questions and the counts after their time', async () => {
    const { id } = await signUp()
    for (const day of ['2026-09-23', '2026-09-24']) {
      await ctx.prisma.assistantQuestion.create({ data: { course: 'c', lessonId: 'l', day, fen: START, question: 'x', origin: 'engine', durationMs: 1, costMicros: 1 } })
      await ctx.prisma.assistantUsage.create({ data: { userId: id, day, count: 1 } })
    }
    expect(await ctx.app.get(PrismaDataRetentionRepository).deleteAssistantQuestionsBefore('2026-09-24')).toBe(1)
    expect((await ctx.prisma.assistantQuestion.findMany()).map((row) => row.day)).toEqual(['2026-09-24'])
    expect((await ctx.prisma.assistantUsage.findMany()).map((row) => row.day)).toEqual(['2026-09-24'])
  })
})
