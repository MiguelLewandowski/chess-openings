import request from 'supertest'
import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { PUZZLE_DAILY_XP_CAP, PUZZLE_START_RATING, PUZZLE_SOLVED_XP, RUSH_DURATION_MS, puzzleBand } from '@chess-openings/domain'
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
      data: { lichessId, ...MATE, rating, band: puzzleBand(rating), themes: extra.themes ?? ['mate', 'mateIn2'], openingTags: extra.openingTags ?? [], seed: extra.seed ?? 1000, popularity: extra.popularity ?? 95, nbPlays: 1000 },
    })
  }

  // The API served this puzzle to the student some seconds ago (as GET /next does).
  async function served(puzzleId: string, msAgo = 10_000) {
    const user = await ctx.prisma.user.findFirstOrThrow({ select: { id: true } })
    await ctx.prisma.puzzleServe.upsert({
      where: { userId_puzzleId: { userId: user.id, puzzleId } },
      create: { userId: user.id, puzzleId, servedAt: new Date(Date.now() - msAgo) },
      update: { servedAt: new Date(Date.now() - msAgo) },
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
    await served(p.id)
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

  it('gives the same puzzle back until it is answered, one per source', async () => {
    for (let i = 0; i < 6; i++) await puzzle(`p${i}`, 560 + i, { themes: ['fork'], seed: i * 300_000_000 })
    const next = async (query = '') => (await request(app.getHttpServer()).get(`/api/puzzles/next${query}`).set('Authorization', auth())).body.puzzle
    const first = await next()
    for (let i = 0; i < 4; i++) expect((await next()).id).toBe(first.id)

    // Moving on after an answer that was not saved brings another one, which then stays.
    const second = await next(`?after=${first.id}`)
    expect(second.id).not.toBe(first.id)
    expect((await next()).id).toBe(second.id)

    // Answered, it does not come back.
    await served(second.id)
    await ctx.prisma.puzzleServe.updateMany({ where: { puzzleId: second.id }, data: { servedAt: new Date(Date.now() - 5000) } })
    await request(app.getHttpServer()).post(`/api/puzzles/${second.id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId: randomUUID() }).expect(200)
    expect((await next()).id).not.toBe(second.id)

    // Each source keeps its own.
    const training = await next()
    const theme = await next('?source=theme&theme=fork')
    expect((await next('?source=theme&theme=fork')).id).toBe(theme.id)
    if (theme.id !== training.id) expect((await next()).id).toBe(training.id)
  })

  it('counts a wrong move as a failure that lowers the rating', async () => {
    const p = await puzzle('miss', 600)
    await served(p.id)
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

  it('trains hanging pieces without mates, widening the range instead of repeating, and keeps the theme', async () => {
    const hanging = ['hangingPiece', 'advantage']
    for (let i = 0; i < 12; i++) await puzzle(`free${i}`, i < 4 ? 560 + i : 1100 + i * 40, { themes: hanging, seed: i * 1000 })
    for (let i = 0; i < 12; i++) await puzzle(`mate${i}`, 555 + i, { themes: ['hangingPiece', 'mate', 'mateIn1'], seed: i * 1000 + 1 })
    // One handed out before the rule existed does not come back.
    const user = await ctx.prisma.user.findFirstOrThrow({ select: { id: true } })
    const old = await ctx.prisma.puzzle.findUniqueOrThrow({ where: { lichessId: 'mate0' } })
    await ctx.prisma.puzzleServe.create({ data: { userId: user.id, puzzleId: old.id, source: 'theme:hangingPiece' } })

    const seen = new Set<string>()
    for (let i = 0; i < 12; i++) {
      const { body } = await request(app.getHttpServer()).get('/api/puzzles/next?source=theme&theme=hangingPiece').set('Authorization', auth()).expect(200)
      expect(body.puzzle.themes).not.toContain('mate')
      seen.add(body.puzzle.id)
      await served(body.puzzle.id)
      await request(app.getHttpServer()).post(`/api/puzzles/${body.puzzle.id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId: randomUUID(), source: 'theme' }).expect(200)
    }
    expect(seen.size).toBe(12)
    expect(await ctx.prisma.puzzleAttempt.count({ where: { theme: 'hangingPiece' } })).toBe(12)

    // The training without a theme keeps none.
    const { body } = await request(app.getHttpServer()).get('/api/puzzles/next').set('Authorization', auth())
    await served(body.puzzle.id)
    await request(app.getHttpServer()).post(`/api/puzzles/${body.puzzle.id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId: randomUUID() }).expect(200)
    expect(await ctx.prisma.puzzleAttempt.count({ where: { theme: null } })).toBe(1)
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
    await served(first.body.puzzle.id)

    await request(app.getHttpServer()).post(`/api/puzzles/${first.body.puzzle.id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId: randomUUID(), source: 'daily' })
    const second = await request(app.getHttpServer()).get('/api/puzzles/daily').set('Authorization', auth())
    expect(second.body).toMatchObject({ puzzle: { id: first.body.puzzle.id }, result: 'solved' })
  })

  it('runs the quick mode: the API opens the run, closes it once and pays a capped XP', async () => {
    for (let i = 0; i < 10; i++) await puzzle(`r${i}`, 500 + i * 25, { seed: i })
    const start = await request(app.getHttpServer()).post('/api/puzzles/rush').set('Authorization', auth())
    expect(start.status).toBe(200)
    expect(start.body.puzzles.length).toBeGreaterThan(0)
    const { runId } = start.body
    const stored = await ctx.prisma.puzzleRushRun.findUniqueOrThrow({ where: { id: runId } })
    expect(stored.puzzleIds).toEqual(start.body.puzzles.map((p: { id: string }) => p.id))

    const finish = (id: string, score: number) => request(app.getHttpServer()).post(`/api/puzzles/rush/${id}/finish`).set('Authorization', auth()).send({ score })
    const served = start.body.puzzles.length
    expect((await finish(runId, served + 1)).status).toBe(400)

    const done = await finish(runId, served)
    expect(done.body).toMatchObject({ score: served, best: served, newBest: true, xpEarned: Math.floor(served / 2) })
    // A resend answers what was recorded and pays nothing more.
    expect((await finish(runId, served)).body).toMatchObject({ best: served, xpEarned: Math.floor(served / 2) })
    expect((await ctx.prisma.user.findFirstOrThrow({ select: { xp: true } })).xp).toBe(Math.floor(served / 2))

    expect((await finish('nope', 1)).status).toBe(404)
    expect((await finish(runId, 500)).status).toBe(400)
  })

  it('refuses a quick run finished long after its clock ran out', async () => {
    await puzzle('late', 500, { seed: 1 })
    const { body } = await request(app.getHttpServer()).post('/api/puzzles/rush').set('Authorization', auth())
    await ctx.prisma.puzzleRushRun.update({ where: { id: body.runId }, data: { startedAt: new Date(Date.now() - RUSH_DURATION_MS - 5 * 60_000) } })
    const res = await request(app.getHttpServer()).post(`/api/puzzles/rush/${body.runId}/finish`).set('Authorization', auth()).send({ score: 1 })
    expect(res.status).toBe(400)
  })

  it('refuses an answer to a puzzle never served, and one sent right after serving', async () => {
    const p = await puzzle('unserved', 600)
    const send = () => request(app.getHttpServer()).post(`/api/puzzles/${p.id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId: randomUUID() })
    expect((await send()).status).toBe(400)
    await served(p.id, 200)
    expect((await send()).status).toBe(400)
    expect(await ctx.prisma.puzzleAttempt.count()).toBe(0)
  })

  it('stops paying puzzle XP at the daily cap, and keeps the history when a puzzle is deleted', async () => {
    const p = await puzzle('capped', 600)
    const old = await puzzle('old', 600, { seed: 5 })
    const user = await ctx.prisma.user.findFirstOrThrow({ select: { id: true } })
    await ctx.prisma.puzzleAttempt.create({
      data: { userId: user.id, attemptId: randomUUID(), puzzleId: old.id, result: 'solved', rated: true, ratingBefore: 800, ratingAfter: 810, xpEarned: PUZZLE_DAILY_XP_CAP - 1, source: 'adaptive' },
    })
    await served(p.id)
    const res = await request(app.getHttpServer()).post(`/api/puzzles/${p.id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId: randomUUID() })
    expect(res.body).toMatchObject({ xpEarned: 1, dailyCapReached: true })

    await expect(ctx.prisma.puzzle.delete({ where: { id: old.id } })).rejects.toThrow()
  })

  it('lists a theme as weak once it is missed often', async () => {
    const ids: string[] = []
    for (let i = 0; i < 8; i++) ids.push((await puzzle(`f${i}`, 600, { themes: ['fork'], seed: 100 + i })).id)
    for (let i = 0; i < 8; i++) ids.push((await puzzle(`p${i}`, 600, { themes: ['pin'], seed: 200 + i })).id)
    for (const id of ids) await served(id)
    for (const [i, id] of ids.entries()) {
      const mistakes = i < 8 && i % 2 === 0 ? 1 : 0
      await request(app.getHttpServer()).post(`/api/puzzles/${id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, mistakes, attemptId: randomUUID() })
    }
    const res = await request(app.getHttpServer()).get('/api/puzzles/overview').set('Authorization', auth())
    expect(res.body.dashboard.weak.map((w: { theme: string }) => w.theme)).toEqual(['fork'])
    expect(res.body.solved).toBe(12)
  })
})
