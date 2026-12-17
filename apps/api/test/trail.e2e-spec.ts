import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG, type TrailProgress } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const SCHOLARS_MATE = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']

describe('TrailController (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let auth: string
  let userId: string

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    const register = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'trail@example.com', password: 'securepass123', name: 'Trail' })
    auth = `Bearer ${register.body.token}`
    userId = (await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'trail@example.com' } })).id
  })

  afterAll(() => app.close())

  // A tutorial course with `count` lessons, each with its main exercise.
  async function course(slug: string, count: number, isTutorial = true) {
    const opening = await ctx.prisma.opening.create({ data: { name: slug, slug, isTutorial } })
    const lessons = []
    for (let order = 1; order <= count; order++) {
      const lesson = await ctx.prisma.lesson.create({
        data: { title: `${slug} ${order}`, order, openingId: opening.id, exercises: { create: [{ title: 'main', type: 'PRACTICE' }] } },
        include: { exercises: true },
      })
      lessons.push(lesson)
    }
    return lessons
  }

  const trail = async (): Promise<TrailProgress> => {
    const res = await request(app.getHttpServer()).get('/api/trail').set('Authorization', auth).expect(200)
    return res.body
  }

  it('GET /api/trail without a token → 401', () => request(app.getHttpServer()).get('/api/trail').expect(401))

  it('starts on the first lesson of how the pieces move, then moves on as lessons are done', async () => {
    const firstSteps = await course(FIRST_STEPS_SLUG, 10)
    await course(FUNDAMENTALS_SLUG, 20)

    const fresh = await trail()
    expect(fresh.started).toBe(false)
    expect(fresh.next).toEqual({ phase: 'rules', step: 'pieces-lines', to: { kind: 'lesson', lessonId: firstSteps[0].id } })

    for (const lesson of firstSteps.slice(0, 4)) {
      await ctx.prisma.userProgress.create({ data: { userId, exerciseId: lesson.exercises[0].id } })
    }
    const after = await trail()
    expect(after.started).toBe(true)
    expect(after.phases[0].steps[0]).toMatchObject({ key: 'pieces-lines', done: true, current: 4, target: 4 })
    expect(after.next).toEqual({ phase: 'rules', step: 'pieces-jumps', to: { kind: 'lesson', lessonId: firstSteps[4].id } })
  })

  it('counts a won game against a bot, solved puzzles of a theme and lessons of an opening course', async () => {
    await ctx.prisma.sparringGame.create({
      data: { userId, gameId: 'g1', startFen: START, moves: SCHOLARS_MATE, player: 'white', level: 'l600', ending: 'checkmate', studentMoves: 4, xpEarned: 0 },
    })
    const puzzle = await ctx.prisma.puzzle.create({
      data: { lichessId: 'p1', fen: START, moves: 'e2e4 e7e5', rating: 800, themes: ['mateIn1', 'short'], band: 16 },
    })
    await ctx.prisma.puzzleAttempt.createMany({
      data: ['a1', 'a2'].map((attemptId) => ({ userId, attemptId, puzzleId: puzzle.id, result: 'solved', rated: false, ratingBefore: 800, ratingAfter: 800, xpEarned: 0, source: 'theme' })),
    })
    const opening = await course('abertura-do-bispo', 3, false)
    for (const lesson of opening) await ctx.prisma.userProgress.create({ data: { userId, exerciseId: lesson.exercises[0].id } })

    const all = (await trail()).phases.flatMap((p) => p.steps)
    expect(all.find((s) => s.key === 'first-game')).toMatchObject({ done: true })
    expect(all.find((s) => s.key === 'beat-bento')).toMatchObject({ current: 1, target: 3 })
    expect(all.find((s) => s.key === 'beat-clara')).toMatchObject({ done: true })
    expect(all.find((s) => s.key === 'beat-davi')).toMatchObject({ done: false })
    // The same puzzle solved twice counts once.
    expect(all.find((s) => s.key === 'mate-in-one')).toMatchObject({ current: 1, target: 12 })
    expect(all.find((s) => s.key === 'opening-course')).toMatchObject({ done: true, current: 3 })
    // Without the tutorials in the library, a lesson step leads nowhere and is never done.
    expect(all.find((s) => s.key === 'pieces-lines')).toMatchObject({ done: false, to: { kind: 'lesson', lessonId: null } })
  })

  it('counts a lost game as a played game, not a win', async () => {
    await ctx.prisma.sparringGame.create({
      data: { userId, gameId: 'g2', startFen: START, moves: SCHOLARS_MATE, player: 'black', level: 'l400', ending: 'checkmate', studentMoves: 3, xpEarned: 0 },
    })
    const all = (await trail()).phases.flatMap((p) => p.steps)
    expect(all.find((s) => s.key === 'first-game')).toMatchObject({ done: true })
    expect(all.find((s) => s.key === 'beat-bento')).toMatchObject({ current: 0 })
  })
})
