import { randomUUID } from 'node:crypto'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { IngestStudy, type LessonDetail } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'

const MEASURED = '{[%also -]}'
// 2...Nf6 is the line; 2...Bc5 and 2...d6 are answered; nobody answers 2...h6, nor measured 3.d4 against 2...c6.
const LESSON = `[Event "Um"]
[StudyName "Curso"]
[ChapterName "Um"]
[Orientation "white"]

1. e4 ${MEASURED} e5 2. Bc4 ${MEASURED} Nf6 {[%share 0.5]} (2... Bc5 {[%share 0.3]} 3. Nf3 ${MEASURED} d6) (2... d6 {[%share 0.1]} 3. d4 ${MEASURED}) (2... h6) (2... c6 3. d4) 3. d3 ${MEASURED} Nc6 4. Nf3 ${MEASURED} *
`
const MAIN = ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'Nc6', 'Nf3']
const BISHOP = ['e4', 'e5', 'Bc4', 'Bc5', 'Nf3', 'd6']
const PAWN = ['e4', 'e5', 'Bc4', 'd6', 'd4']
const RUN = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }

const engine = { getEvaluationsBatch: async () => ({}) }
const coach = { generateExplanationsBatch: async () => ({}) }

describe('Practice that takes a deviation (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string
  let lessonId: string
  let practiceId: string

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })
  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    await new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository)).execute(LESSON, { useAuthorComments: true })
    const practice = await ctx.prisma.exercise.findFirstOrThrow({ where: { type: 'PRACTICE' } })
    practiceId = practice.id
    lessonId = practice.lessonId
    token = (await request(app.getHttpServer()).post('/api/auth/guest')).body.token
  })
  let random: jest.SpyInstance | undefined
  // Only this one: restoring every mock would bring back the rate limit createTestApp turns off.
  afterEach(() => random?.mockRestore())
  afterAll(() => app.close())

  const send = (body: object) =>
    request(app.getHttpServer()).post(`/api/progress/${practiceId}`).set('Authorization', `Bearer ${token}`).send({ ...RUN, attemptId: randomUUID(), ...body })
  const paths = async (as = token): Promise<LessonDetail['paths']> =>
    (await request(app.getHttpServer()).get(`/api/lessons/${lessonId}`).set('Authorization', `Bearer ${as}`).expect(200)).body.paths
  const shown = async () => (await ctx.prisma.practiceSubmission.findMany({ select: { shown: true }, orderBy: { createdAt: 'asc' } })).map((run) => run.shown)
  // Everything a run changes besides itself.
  const student = async () => ({
    ...(await ctx.prisma.user.findFirstOrThrow({ select: { xp: true, dailyXp: true, streak: true, lastStudyDate: true } })),
    progress: await ctx.prisma.userProgress.findMany(),
  })
  const runs = () => ctx.prisma.practiceSubmission.findMany({ select: { path: true, missedMoves: true }, orderBy: { createdAt: 'asc' } })

  it('draws the next practice among the paths seen, and says which deviation to show next', async () => {
    random = jest.spyOn(Math, 'random').mockReturnValue(0.99)
    expect(await paths()).toEqual({ seen: 0, total: 3, next: MAIN, fresh: BISHOP, freshReply: 4 })

    await send({ path: MAIN }).expect(201)
    expect(await paths()).toEqual({ seen: 1, total: 3, next: MAIN, fresh: BISHOP, freshReply: 4 })

    await send({ path: MAIN, shown: [BISHOP] }).expect(201)
    expect(await paths()).toEqual({ seen: 2, total: 3, next: BISHOP, fresh: PAWN, freshReply: 4 })

    await send({ path: PAWN }).expect(201)
    expect(await paths()).toMatchObject({ seen: 3, total: 3, fresh: null, freshReply: null })
  })

  it('adds the deviations accepted after the run was recorded, and nothing else', async () => {
    const attemptId = randomUUID()
    const first = await send({ attemptId, path: MAIN, mistakes: 1 }).expect(201)
    const before = await student()

    // The page may have lost count by now: only `shown` is read.
    const second = await send({ attemptId, path: BISHOP, mistakes: 9, shown: [BISHOP] }).expect(201)
    const { quality, xpEarned, nextReview, pawn } = first.body
    expect(second.body).toMatchObject({ quality, xpEarned, nextReview, pawn: { to: pawn.to } })
    expect(await student()).toEqual(before)
    expect(await runs()).toHaveLength(1)
    expect(await shown()).toEqual([[BISHOP.join(' ')]])

    await send({ attemptId, shown: [PAWN, BISHOP] }).expect(201)
    await send({ attemptId }).expect(201)
    expect(await shown()).toEqual([[BISHOP.join(' '), PAWN.join(' ')]])
    expect(await student()).toEqual(before)
  })

  it('keeps both deviations when two sends arrive at once, before or after the run is recorded', async () => {
    const attemptId = randomUUID()
    const twice = () => Promise.all([BISHOP, PAWN].map((path) => send({ attemptId, path: MAIN, shown: [path] }).expect(201)))
    await twice()
    expect((await shown()).map((list) => [...(list as string[])].sort())).toEqual([[BISHOP.join(' '), PAWN.join(' ')].sort()])
    const before = await student()

    const later = randomUUID()
    await send({ attemptId: later, path: MAIN }).expect(201)
    const recorded = await student()
    await Promise.all(Array.from({ length: 6 }, (_, i) => send({ attemptId: later, shown: [i % 2 ? BISHOP : PAWN] }).expect(201)))
    expect((await shown())[1]).toHaveLength(2)
    expect(await student()).toEqual(recorded)
    expect(recorded.xp).toBeGreaterThan(before.xp)
  })

  it('refuses a list of deviations that is not one, and keeps only what the lesson has', async () => {
    for (const bad of ['e4', ['e4', 'e5'], [['drop table']], [[]], [Array.from({ length: 101 }, () => 'e4')], Array.from({ length: 21 }, () => ['e4'])]) {
      await send({ shown: bad }).expect(400)
    }
    await send({ shown: [['d4']] }).expect(201)
    expect(await shown()).toEqual([null])
  })

  it('keeps a move missed in a deviation with its own position and the move expected there', async () => {
    await send({ mistakes: 1, path: BISHOP, missed: [{ move: 3, played: 'd3' }] }).expect(201)
    const { fen } = await ctx.prisma.move.findFirstOrThrow({ where: { san: 'Bc5' } })
    expect(await runs()).toEqual([{ path: BISHOP.join(' '), missedMoves: [{ move: 3, fen, expected: 'Nf3', played: 'd3' }] }])
  })

  it('still records a page that sends no path, as the main line', async () => {
    await send({ mistakes: 1, missed: [{ move: 3, played: 'Nf3' }] }).expect(201)
    const { fen } = await ctx.prisma.move.findFirstOrThrow({ where: { san: 'Nf6' } })
    expect(await runs()).toEqual([{ path: null, missedMoves: [{ move: 3, fen, expected: 'd3', played: 'Nf3' }] }])
    expect(await paths()).toMatchObject({ seen: 1, total: 3 })
  })

  it('keeps only the part of the path the lesson has, and refuses what is not a move', async () => {
    await send({ path: ['e4', 'e5', 'Nc3'] }).expect(201)
    await send({ path: ['d4'] }).expect(201)
    expect((await runs()).map((run) => run.path)).toEqual(['e4 e5', null])
    await send({ path: ['e4', 'drop table'] }).expect(400)
    await send({ path: Array.from({ length: 101 }, () => 'e4') }).expect(400)
  })

  it('keeps one pawn and one date for the lesson, whatever the path', async () => {
    await send({ path: MAIN }).expect(201)
    await send({ path: BISHOP }).expect(201)
    expect(await ctx.prisma.userProgress.findMany({ select: { exerciseId: true } })).toEqual([{ exerciseId: practiceId }])
  })

  it('goes with the visitor who creates an account', async () => {
    await send({ path: MAIN }).expect(201)
    await send({ path: MAIN, shown: [BISHOP] }).expect(201)
    const account = { email: 'ana@example.com', password: 'securepass123', name: 'Ana' }
    const { body } = await request(app.getHttpServer()).post('/api/auth/register').set('Authorization', `Bearer ${token}`).send(account).expect(201)
    expect(await paths(body.token)).toMatchObject({ seen: 2, total: 3 })
  })
})
