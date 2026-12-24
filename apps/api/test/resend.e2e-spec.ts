import request from 'supertest'
import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { buildCoordinateRound, puzzleBand } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const SENDS = 8
const CLEAN = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }
// A real Lichess puzzle (00BJm): after 18...Qd5 the bishop on e7 is loose.
const PUZZLE = {
  lichessId: '00BJm',
  fen: 'r2q1rk1/1Q2bppp/p1N1p3/1p6/2pP1n2/2P5/PP3PPP/R4RK1 b - - 1 18',
  moves: 'd8d5 c6e7 g8h8 e7d5',
  rating: 1142,
  band: puzzleBand(1142),
  themes: ['hangingPiece'],
  openingTags: [],
}
const served = () => new Date(Date.now() - 10_000)

// The same answer sent many times at once (a tab that retries on a bad network). The sends wait in
// line for the student's row, each holding a connection: whatever they need must come from the one
// they hold, or a handful of them stops the API for everyone.
describe('The same answer sent many times at once (e2e, two connections)', () => {
  let ctx: TestContext
  let app: INestApplication
  let userId: string
  let auth: string

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL as string)
    url.searchParams.set('connection_limit', '2')
    process.env.DATABASE_URL = url.toString()
    ctx = await createTestApp()
    app = ctx.app
    await app.listen(0)
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    const res = await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'ana@example.com', password: 'securepass123', name: 'Ana' })
    userId = res.body.user.id
    auth = `Bearer ${res.body.token}`
  })

  afterAll(() => app.close())

  async function expectPaidOnce(path: string, body: object) {
    const answers = await Promise.all(
      Array.from({ length: SENDS }, () => request(app.getHttpServer()).post(path).set('Authorization', auth).send(body)),
    )
    expect(answers.map((res) => res.status)).toEqual(Array(SENDS).fill(200))
    const [first] = answers
    expect(first.body.xpEarned).toBeGreaterThan(0)
    for (const { body: answer } of answers) expect(answer).toMatchObject({ xpEarned: first.body.xpEarned, streak: 1, dailyGoal: { xp: first.body.xpEarned } })
    expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id: userId } })).xp).toBe(first.body.xpEarned)
  }

  it('a puzzle', async () => {
    const { id: puzzleId } = await ctx.prisma.puzzle.create({ data: PUZZLE })
    await ctx.prisma.puzzleServe.create({ data: { userId, puzzleId, servedAt: served() } })
    await expectPaidOnce(`/api/puzzles/${puzzleId}/attempts`, { ...CLEAN, attemptId: randomUUID() })
  })

  it('a mistake from the student\'s own games', async () => {
    const card = await ctx.prisma.gameMistake.create({
      data: {
        userId,
        platform: 'lichess',
        gameId: 'golden1',
        gameUrl: 'https://lichess.org/golden1',
        ply: 6,
        fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
        playedMove: 'h5f3',
        playedSan: 'Qf3',
        bestMove: 'h5f7',
        bestSan: 'Qxf7#',
        kind: 'missed-mate',
        servedAt: served(),
      },
    })
    await expectPaidOnce(`/api/mistakes/${card.id}/attempts`, { ...CLEAN, attemptId: randomUUID() })
  })

  it('a loose-piece question', async () => {
    const { id: puzzleId } = await ctx.prisma.puzzle.create({ data: PUZZLE })
    const card = await ctx.prisma.safetyCard.create({ data: { userId, puzzleId, kind: 'win', servedAt: served() } })
    await expectPaidOnce(`/api/safety/${card.id}/attempts`, { squares: ['e7'], attemptId: randomUUID() })
  })

  it('a coordinates round', async () => {
    const answers = buildCoordinateRound(() => 0.4).map((question) => ({
      question,
      answer: question.kind === 'square' ? question.target : question.kind === 'file' ? `${question.target}2` : `b${question.target}`,
      ms: 1200,
    }))
    await expectPaidOnce('/api/coordinates/rounds', { roundId: randomUUID(), kind: 'full', mode: 'find', side: 'white', answers })
  })
})
