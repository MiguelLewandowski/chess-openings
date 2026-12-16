import request from 'supertest'
import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { PUZZLE_START_RATING, PUZZLE_SOLVED_XP } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const CLEAN = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }
// A real Lichess puzzle (00sHx): after Black's ...Kd7, Be6+ Kd8 Qf8#.
const MATE = {
  fen: 'q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17',
  moves: 'e8d7 a2e6 d7d8 f7f8',
}

describe('PuzzleController (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string
  const auth = () => `Bearer ${token}`

  async function puzzle(lichessId: string, rating: number, extra: { themes?: string[]; openingTags?: string[]; seed?: number; popularity?: number } = {}) {
    return ctx.prisma.puzzle.create({
      data: { lichessId, ...MATE, rating, themes: extra.themes ?? ['mate', 'mateIn2'], openingTags: extra.openingTags ?? [], seed: extra.seed ?? 1000, popularity: extra.popularity ?? 95, nbPlays: 1000 },
    })
  }

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    const register = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'student@example.com', password: 'securepass123', name: 'Student' })
    token = register.body.token
  })

  afterAll(() => app.close())

  it('GET /api/puzzles/next without a token → 401', async () => {
    expect((await request(app.getHttpServer()).get('/api/puzzles/next')).status).toBe(401)
  })

  it('gives a new student a puzzle near the target with the opponent move first', async () => {
    await puzzle('near', 560)
    const res = await request(app.getHttpServer()).get('/api/puzzles/next').set('Authorization', auth())

    expect(res.status).toBe(200)
    expect(res.body.player).toEqual({ rating: PUZZLE_START_RATING, ratedAttempts: 0 })
    expect(res.body.puzzle).toMatchObject({ lichessId: 'near', playerColor: 'white' })
    expect(res.body.puzzle.moves[0]).toMatchObject({ san: 'Kd7', isOpponentResponse: true })
  })

  it('rates the first try, pays XP once, and never serves the same puzzle again', async () => {
    const p = await puzzle('one', 600)
    const attemptId = randomUUID()
    const send = () => request(app.getHttpServer()).post(`/api/puzzles/${p.id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId })

    const first = await send()
    expect(first.status).toBe(200)
    expect(first.body).toMatchObject({ result: 'solved', rated: true, ratingBefore: PUZZLE_START_RATING, xpEarned: PUZZLE_SOLVED_XP })
    expect(first.body.ratingAfter).toBeGreaterThan(PUZZLE_START_RATING)

    // The same answer sent again (a lost response): same result, nothing paid twice.
    const again = await send()
    expect(again.body).toMatchObject({ ratingAfter: first.body.ratingAfter, xpEarned: PUZZLE_SOLVED_XP })
    const user = await ctx.prisma.user.findFirstOrThrow({ select: { xp: true, streak: true } })
    expect(user).toEqual({ xp: PUZZLE_SOLVED_XP, streak: 1 })
    expect(await ctx.prisma.puzzleAttempt.count()).toBe(1)

    // A replay with a new id is unrated and unpaid.
    const replay = await request(app.getHttpServer()).post(`/api/puzzles/${p.id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId: randomUUID() })
    expect(replay.body).toMatchObject({ rated: false, xpEarned: 0, ratingAfter: first.body.ratingAfter })

    const next = await request(app.getHttpServer()).get('/api/puzzles/next').set('Authorization', auth())
    expect(next.body.puzzle).toBeNull()
  })

  it('counts a wrong move as a failure that lowers the rating', async () => {
    const p = await puzzle('miss', 600)
    const res = await request(app.getHttpServer())
      .post(`/api/puzzles/${p.id}/attempts`)
      .set('Authorization', auth())
      .send({ ...CLEAN, mistakes: 1, attemptId: randomUUID() })
    expect(res.body).toMatchObject({ result: 'failed', xpEarned: 0 })
    expect(res.body.ratingAfter).toBeLessThan(PUZZLE_START_RATING)
  })

  it('filters by theme and refuses an unknown one', async () => {
    await puzzle('pin', 560, { themes: ['pin'] })
    await puzzle('fork', 560, { themes: ['fork'], seed: 2000 })
    const res = await request(app.getHttpServer()).get('/api/puzzles/next?source=theme&theme=fork').set('Authorization', auth())
    expect(res.body.puzzle.lichessId).toBe('fork')

    const bad = await request(app.getHttpServer()).get('/api/puzzles/next?source=theme&theme=drop-table').set('Authorization', auth())
    expect(bad.status).toBe(400)
  })

  it('serves puzzles of the openings the student practices, by the whole family', async () => {
    await puzzle('italian', 560, { openingTags: ['Italian_Game', 'Italian_Game_Classical_Variation'] })
    await puzzle('sicilian', 560, { openingTags: ['Sicilian_Defense'], seed: 0 })
    const opening = await ctx.prisma.opening.create({
      data: {
        name: 'Abertura Italiana',
        slug: 'abertura-italiana',
        styleTags: [],
        lessons: { create: { title: 'Giuoco Piano', order: 1, exercises: { create: { title: 'Practice', type: 'PRACTICE' } } } },
      },
      include: { lessons: { include: { exercises: true } } },
    })

    const before = await request(app.getHttpServer()).get('/api/puzzles/next?source=openings').set('Authorization', auth())
    expect(before.body.puzzle).toBeNull()

    await request(app.getHttpServer()).post(`/api/progress/${opening.lessons[0].exercises[0].id}`).set('Authorization', auth()).send(CLEAN)
    const after = await request(app.getHttpServer()).get('/api/puzzles/next?source=openings').set('Authorization', auth())
    expect(after.body.puzzle.lichessId).toBe('italian')

    const overview = await request(app.getHttpServer()).get('/api/puzzles/overview').set('Authorization', auth())
    expect(overview.body.openings).toEqual([{ name: 'Abertura Italiana', puzzles: 1 }])
  })

  it('gives everyone the same puzzle of the day and reports the answer to it', async () => {
    await puzzle('daily-a', 800, { seed: 10 })
    await puzzle('daily-b', 900, { seed: 2 ** 30 })
    await puzzle('too-hard', 1500, { seed: 20 })
    const first = await request(app.getHttpServer()).get('/api/puzzles/daily').set('Authorization', auth())
    expect(['daily-a', 'daily-b']).toContain(first.body.puzzle.lichessId)
    expect(first.body.result).toBeNull()

    await request(app.getHttpServer()).post(`/api/puzzles/${first.body.puzzle.id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId: randomUUID(), source: 'daily' })
    const second = await request(app.getHttpServer()).get('/api/puzzles/daily').set('Authorization', auth())
    expect(second.body).toMatchObject({ puzzle: { id: first.body.puzzle.id }, result: 'solved' })
  })

  it('runs the quick mode: a climbing batch, a capped XP, the best kept, an impossible score refused', async () => {
    for (let i = 0; i < 10; i++) await puzzle(`r${i}`, 500 + i * 25, { seed: i })
    const start = await request(app.getHttpServer()).get('/api/puzzles/rush').set('Authorization', auth())
    expect(start.body.puzzles.length).toBeGreaterThan(0)

    const attemptId = randomUUID()
    const done = await request(app.getHttpServer()).post('/api/puzzles/rush').set('Authorization', auth()).send({ score: 8, attemptId })
    expect(done.body).toMatchObject({ score: 8, best: 8, newBest: true, xpEarned: 4 })
    const resent = await request(app.getHttpServer()).post('/api/puzzles/rush').set('Authorization', auth()).send({ score: 8, attemptId })
    expect(resent.body).toMatchObject({ best: 8, xpEarned: 4 })
    expect((await ctx.prisma.user.findFirstOrThrow({ select: { xp: true } })).xp).toBe(4)

    const forged = await request(app.getHttpServer()).post('/api/puzzles/rush').set('Authorization', auth()).send({ score: 900, attemptId: randomUUID() })
    expect(forged.status).toBe(400)
  })

  it('lists a theme as weak once it is missed often', async () => {
    const ids: string[] = []
    for (let i = 0; i < 8; i++) ids.push((await puzzle(`f${i}`, 600, { themes: ['fork'], seed: 100 + i })).id)
    for (let i = 0; i < 8; i++) ids.push((await puzzle(`p${i}`, 600, { themes: ['pin'], seed: 200 + i })).id)
    for (const [i, id] of ids.entries()) {
      const mistakes = i < 8 && i % 2 === 0 ? 1 : 0
      await request(app.getHttpServer()).post(`/api/puzzles/${id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, mistakes, attemptId: randomUUID() })
    }
    const res = await request(app.getHttpServer()).get('/api/puzzles/overview').set('Authorization', auth())
    expect(res.body.dashboard.weak.map((w: { theme: string }) => w.theme)).toEqual(['fork'])
    expect(res.body.solved).toBe(12)
  })
})
