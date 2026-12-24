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
  afterEach(() => jest.restoreAllMocks())
  afterAll(() => app.close())

  const send = (body: object) =>
    request(app.getHttpServer()).post(`/api/progress/${practiceId}`).set('Authorization', `Bearer ${token}`).send({ ...RUN, attemptId: randomUUID(), ...body })
  const paths = async (as = token): Promise<LessonDetail['paths']> =>
    (await request(app.getHttpServer()).get(`/api/lessons/${lessonId}`).set('Authorization', `Bearer ${as}`).expect(200)).body.paths
  const runs = () => ctx.prisma.practiceSubmission.findMany({ select: { path: true, missedMoves: true }, orderBy: { createdAt: 'asc' } })

  it('counts the paths and draws the next one: the main line, then one new deviation at a time', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.99)
    expect(await paths()).toEqual({ seen: 0, total: 3, next: MAIN, isNew: false })

    await send({ path: MAIN }).expect(201)
    expect(await paths()).toEqual({ seen: 1, total: 3, next: BISHOP, isNew: true })

    await send({ path: BISHOP }).expect(201)
    expect(await paths()).toEqual({ seen: 2, total: 3, next: ['e4', 'e5', 'Bc4', 'd6', 'd4'], isNew: true })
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
    await send({ path: BISHOP }).expect(201)
    const account = { email: 'ana@example.com', password: 'securepass123', name: 'Ana' }
    const { body } = await request(app.getHttpServer()).post('/api/auth/register').set('Authorization', `Bearer ${token}`).send(account).expect(201)
    expect(await paths(body.token)).toMatchObject({ seen: 2, total: 3 })
  })
})
