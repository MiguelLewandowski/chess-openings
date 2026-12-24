import { randomUUID } from 'node:crypto'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2'
// 1.e4 e5 2.Nf3, the student with White.
const LINE = [
  { san: 'e4', fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', isOpponentResponse: false },
  { san: 'e5', fen: AFTER_E5, isOpponentResponse: true },
  { san: 'Nf3', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', isOpponentResponse: false },
]
const RUN = { mistakes: 1, pieceHints: 0, revealedMoves: 1 }
const DETAIL = { missed: [{ move: 2, played: 'Nc3' }], helped: [{ move: 2, help: 'answer' }], seconds: 48 }

describe('Moves that slipped in a practice (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string
  let lessons: { id: string; exerciseId: string }[]

  const register = async (email: string): Promise<string> =>
    (await request(app.getHttpServer()).post('/api/auth/register').send({ email, password: 'securepass123', name: 'Student' })).body.token

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    token = await register('student@example.com')
    const opening = await ctx.prisma.opening.create({ data: { name: 'Italian Game', slug: 'italian-game', styleTags: [] } })
    lessons = []
    for (const order of [1, 2]) {
      const lesson = await ctx.prisma.lesson.create({
        data: { title: `Lesson ${order}`, order, openingId: opening.id, exercises: { create: { title: 'Practice', type: 'PRACTICE', initialFen: START } } },
        include: { exercises: true },
      })
      const exerciseId = lesson.exercises[0].id
      let parentId: string | null = null
      for (const move of LINE) parentId = (await ctx.prisma.move.create({ data: { ...move, exerciseId, parentId } })).id
      lessons.push({ id: lesson.id, exerciseId })
    }
  })

  afterAll(() => app.close())

  const send = (body: object, lesson = 0) =>
    request(app.getHttpServer()).post(`/api/progress/${lessons[lesson].exerciseId}`).set('Authorization', `Bearer ${token}`).send(body)
  const missedMoves = (query = '', as = token) =>
    request(app.getHttpServer()).get(`/api/progress/missed-moves${query}`).set('Authorization', `Bearer ${as}`)
  const rows = () => ctx.prisma.practiceSubmission.findMany({ select: { missedMoves: true, helpedMoves: true, seconds: true } })

  it('keeps the position, the move of the line and what was played, and the same grade and XP', async () => {
    const plain = await send({ ...RUN, attemptId: randomUUID() })
    const detailed = await send({ ...RUN, ...DETAIL, attemptId: randomUUID() }, 1)

    expect(detailed.status).toBe(201)
    expect(detailed.body.quality).toBe(plain.body.quality)
    expect(detailed.body.xpEarned).toBe(plain.body.xpEarned)
    expect(await rows()).toEqual(
      expect.arrayContaining([
        { missedMoves: null, helpedMoves: null, seconds: null },
        {
          missedMoves: [{ move: 2, fen: AFTER_E5, expected: 'Nf3', played: 'Nc3' }],
          helpedMoves: [{ move: 2, fen: AFTER_E5, expected: 'Nf3', help: 'answer' }],
          seconds: 48,
        },
      ]),
    )
  })

  it('a resend keeps the first record', async () => {
    const attemptId = randomUUID()
    await send({ ...RUN, ...DETAIL, attemptId })
    await send({ ...RUN, missed: [], helped: [], seconds: 900, attemptId })

    expect(await rows()).toMatchObject([{ missedMoves: [{ played: 'Nc3' }], seconds: 48 }])
  })

  it('lists the missed moves, newest practice first, leaving out clean runs and older pages', async () => {
    await send({ ...RUN, ...DETAIL, attemptId: randomUUID() })
    await send({ ...RUN, attemptId: randomUUID() }, 1)
    await send({ mistakes: 0, pieceHints: 0, revealedMoves: 0, missed: [], helped: [], seconds: 9, attemptId: randomUUID() }, 1)
    await send({ mistakes: 1, pieceHints: 0, revealedMoves: 0, missed: [{ move: 1, played: 'd4' }], helped: [], seconds: 12, attemptId: randomUUID() }, 1)

    const res = await missedMoves()
    expect(res.status).toBe(200)
    expect(res.body).toEqual([
      expect.objectContaining({ lessonTitle: 'Lesson 2', move: 1, fen: START, expected: 'e4', played: 'd4' }),
      {
        move: 2,
        fen: AFTER_E5,
        expected: 'Nf3',
        played: 'Nc3',
        exerciseId: lessons[0].exerciseId,
        cardKind: null,
        lessonId: lessons[0].id,
        lessonTitle: 'Lesson 1',
        openingName: 'Italian Game',
        openingSlug: 'italian-game',
        openingLanguage: 'pt',
        at: expect.any(String),
      },
    ])

    const one = await missedMoves(`?lessonId=${lessons[0].id}`)
    expect(one.body).toHaveLength(1)
    expect(one.body[0].played).toBe('Nc3')
  })

  it("never shows another student's moves, and asks for a session", async () => {
    await send({ ...RUN, ...DETAIL, attemptId: randomUUID() })

    expect((await missedMoves('', await register('other@example.com'))).body).toEqual([])
    expect((await request(app.getHttpServer()).get('/api/progress/missed-moves')).status).toBe(401)
  })

  it.each([
    ['a move that is not SAN', { missed: [{ move: 1, played: '<b>e4</b>' }] }],
    ['a move number below 1', { missed: [{ move: 0, played: 'd4' }] }],
    ['an unknown hint', { helped: [{ move: 1, help: 'engine' }] }],
    ['a list that is too long', { missed: Array.from({ length: 51 }, () => ({ move: 1, played: 'd4' })) }],
    ['something that is not a list', { missed: { move: 1, played: 'd4' } }],
    ['too many seconds', { seconds: 3601 }],
  ])('rejects %s → 400, nothing recorded', async (_, detail) => {
    expect((await send({ ...RUN, ...detail, attemptId: randomUUID() })).status).toBe(400)
    expect(await rows()).toEqual([])
  })
})
