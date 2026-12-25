import request from 'supertest'
import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { FIRST_STEPS, FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG, TRAIL_BLOCK_SINCE, type TrailProgress } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
// A full game (11 moves of White, more than the 10 of a full game) that White mates with Qxf7#.
const LONG_MATE = [
  'a2a3', 'a7a6', 'h2h3', 'h7h6', 'b2b3', 'a6a5', 'g2g3', 'h6h5', 'h3h4', 'a8a7', 'e2e4',
  'h8h7', 'f1c4', 'a7a8', 'd1f3', 'h7h8', 'g1e2', 'a8a7', 'b1c3', 'h8h7', 'f3f7',
]
// The scholar's mate: a true win in four moves.
const SHORT_MATE = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']
// Back-rank mate in one, as "Play from here", "Redo from this move" or /play?fen=... hand it over.
const CORRIDOR = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'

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

  it('skips the rules for someone who already knows how the pieces move (?skip=rules)', async () => {
    await course(FIRST_STEPS_SLUG, 10)
    const fundamentals = await course(FUNDAMENTALS_SLUG, 20)
    const res = await request(app.getHttpServer()).get('/api/trail?skip=rules').set('Authorization', auth).expect(200)
    expect((res.body as TrailProgress).next).toEqual({ phase: 'no-blunders', step: 'piece-values', to: { kind: 'lesson', lessonId: fundamentals[0].id } })
    expect((await trail()).next?.phase).toBe('rules')
    await request(app.getHttpServer()).get('/api/trail?skip=everything').set('Authorization', auth).expect(400)
  })

  it('GET /api/trail without a token → 401', () => request(app.getHttpServer()).get('/api/trail').expect(401))

  it('starts on the first lesson of how the pieces move, then moves on as lessons are done', async () => {
    const firstSteps = await course(FIRST_STEPS_SLUG, 10)
    await course(FUNDAMENTALS_SLUG, 20)

    const fresh = await trail()
    expect(fresh.started).toBe(false)
    expect(fresh.next).toEqual({ phase: 'rules', step: 'first-piece', to: { kind: 'lesson', lessonId: firstSteps[0].id } })

    // The pawn moved: next comes reading the squares, before the other pieces.
    await ctx.prisma.userProgress.create({ data: { userId, exerciseId: firstSteps[0].exercises[0].id } })
    const pawn = await trail()
    expect(pawn.started).toBe(true)
    expect(pawn.next).toEqual({ phase: 'rules', step: 'read-board', to: { kind: 'coordinates' } })

    for (const lesson of firstSteps.slice(1, 4)) {
      await ctx.prisma.userProgress.create({ data: { userId, exerciseId: lesson.exercises[0].id } })
    }
    const after = await trail()
    expect(after.phases[0].steps[2]).toMatchObject({ key: 'pieces-lines', done: true, current: 3, target: 3 })
    // Lessons ahead do not tick the squares: the trail still points at them.
    expect(after.next).toEqual({ phase: 'rules', step: 'read-board', to: { kind: 'coordinates' } })
  })

  it('counts a won game against a bot, solved puzzles of a theme and lessons of an opening course', async () => {
    await ctx.prisma.sparringGame.create({
      data: { userId, gameId: 'g1', startFen: START, moves: LONG_MATE, player: 'white', level: 'l600', ending: 'checkmate', studentMoves: 11, xpEarned: 0 },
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
    expect(all.find((s) => s.key === 'mate-in-one')).toMatchObject({ current: 1, target: 10 })
    expect(all.find((s) => s.key === 'opening-course')).toMatchObject({ done: true, current: 3 })
    // Without the tutorials in the library, a lesson step leads nowhere and is never done.
    expect(all.find((s) => s.key === 'pieces-lines')).toMatchObject({ done: false, to: { kind: 'lesson', lessonId: null } })
  })

  it('closes a block of puzzles by its first answers, or by the old rule before it changed', async () => {
    const block = async (theme: string, results: string[], createdAt: Date) => {
      for (const [i, result] of results.entries()) {
        const puzzle = await ctx.prisma.puzzle.create({ data: { lichessId: `${theme}${i}`, fen: START, moves: 'e2e4 e7e5', rating: 800, themes: [theme], band: 16 } })
        const at = new Date(createdAt.getTime() + i * 60_000)
        // A miss played again until right is still a miss.
        const answers = result === 'failed' ? ['failed', 'solved'] : [result]
        for (const [j, answer] of answers.entries()) {
          await ctx.prisma.puzzleAttempt.create({ data: { userId, attemptId: `${theme}${i}${j}`, puzzleId: puzzle.id, result: answer, rated: false, ratingBefore: 800, ratingAfter: 800, xpEarned: 0, source: 'theme', createdAt: new Date(at.getTime() + j * 1000) } })
        }
      }
    }
    const since = TRAIL_BLOCK_SINCE.getTime()
    const mixed = Array.from({ length: 12 }, (_, i) => (i % 3 === 0 ? 'failed' : 'solved'))
    await block('mateIn1', mixed, new Date(since + 60_000))
    await block('fork', mixed, new Date(since - 86_400_000))

    const all = (await trail()).phases.flatMap((p) => p.steps)
    expect(all.find((s) => s.key === 'mate-in-one')).toMatchObject({ done: false, current: 8, target: 10 })
    expect(all.find((s) => s.key === 'forks')).toMatchObject({ done: true })
  })

  it('counts an answer in the step of its theme only', async () => {
    const at = new Date(TRAIL_BLOCK_SINCE.getTime() + 60_000)
    const answer = async (id: string, themes: string[], theme: string | null) => {
      const puzzle = await ctx.prisma.puzzle.create({ data: { lichessId: id, fen: START, moves: 'e2e4 e7e5', rating: 800, themes, band: 16 } })
      await ctx.prisma.puzzleAttempt.create({ data: { userId, attemptId: id, puzzleId: puzzle.id, result: 'solved', rated: true, ratingBefore: 800, ratingAfter: 800, xpEarned: 0, source: theme ? 'theme' : 'adaptive', theme, createdAt: at } })
    }
    await answer('chosen', ['hangingPiece', 'fork', 'pin'], 'fork')
    await answer('free', ['pin', 'hangingPiece', 'mate', 'mateIn2'], null)

    const all = (await trail()).phases.flatMap((p) => p.steps)
    const current = (key: string) => all.find((s) => s.key === key)?.current
    expect(['hanging-pieces', 'mate-in-one', 'forks', 'pins', 'mate-in-two'].map(current)).toEqual([0, 0, 1, 1, 0])
  })

  it('counts a win with hints as a played game, not as a bot beaten', async () => {
    const won = { startFen: START, moves: LONG_MATE, player: 'white', level: 'l1000', resigned: false }
    const send = (body: Record<string, unknown>) => request(app.getHttpServer()).post('/api/sparring/games').set('Authorization', auth).send({ ...won, gameId: randomUUID(), ...body }).expect(200)
    const step = async (key: string) => (await trail()).phases.flatMap((p) => p.steps).find((s) => s.key === key)

    await send({ hints: 11, undos: 0, evalShown: false })
    expect(await step('first-game')).toMatchObject({ done: true })
    expect(await step('beat-elisa')).toMatchObject({ done: false })
    await send({ hints: 0, undos: 1, evalShown: false })
    expect(await step('beat-elisa')).toMatchObject({ done: true })
  })

  it('counts a short mate from the starting position as a bot beaten, and pays it like any other game', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/sparring/games')
      .set('Authorization', auth)
      .send({ startFen: START, moves: SHORT_MATE, player: 'white', level: 'l400', resigned: false, gameId: randomUUID(), hints: 0, undos: 0, evalShown: false })
      .expect(200)
    expect(res.body).toMatchObject({ countsForTrail: true, xpEarned: 5, reason: null })
    const steps = (await trail()).phases.flatMap((p) => p.steps)
    expect(steps.find((s) => s.key === 'first-game')).toMatchObject({ done: true })
    expect(steps.find((s) => s.key === 'beat-bento')).toMatchObject({ current: 1 })
  })

  it('follows the lesson by its key through a new order, and drops the one that left the course', async () => {
    const lessons = await course(FIRST_STEPS_SLUG, 10)
    await course(FUNDAMENTALS_SLUG, 20)
    const keys = Object.values(FIRST_STEPS).map((ref) => ref.key)
    for (const [i, { id }] of lessons.entries()) await ctx.prisma.lesson.update({ where: { id }, data: { sourceKey: keys[i], order: 10 - i } })
    expect((await trail()).next).toMatchObject({ step: 'first-piece', to: { lessonId: lessons[0].id } })

    const enPassant = keys.indexOf(FIRST_STEPS.enPassant.key)
    await ctx.prisma.lesson.update({ where: { id: lessons[enPassant].id }, data: { retiredAt: new Date() } })
    const special = (await trail()).phases[0].steps.find((s) => s.key === 'special-moves')
    expect(special).toMatchObject({ target: 2, to: { lessonId: lessons[keys.indexOf(FIRST_STEPS.castling.key)].id } })
  })

  it('keeps "I already know how the pieces move" in the account, and refuses anything else', async () => {
    const answer = (from: string) => request(app.getHttpServer()).put('/api/trail/knows-moves').set('Authorization', auth).send({ from })
    expect((await trail()).knowsMoves).toBeNull()
    await answer('library').expect(204)
    expect(await trail()).toMatchObject({ knowsMoves: 'library', pawn: 4, next: { phase: 'no-blunders' } })
    await answer('trail').expect(204)
    await answer('library').expect(204)
    expect((await trail()).knowsMoves).toBe('trail')
    await answer('nowhere').expect(400)
  })

  it('counts a lost game as a played game, not a win', async () => {
    await ctx.prisma.sparringGame.create({
      data: { userId, gameId: 'g2', startFen: START, moves: LONG_MATE, player: 'black', level: 'l400', ending: 'checkmate', studentMoves: 10, xpEarned: 0 },
    })
    const all = (await trail()).phases.flatMap((p) => p.steps)
    expect(all.find((s) => s.key === 'first-game')).toMatchObject({ done: true })
    expect(all.find((s) => s.key === 'beat-bento')).toMatchObject({ current: 0 })
  })

  it('never counts a mate in one from a set-up position nor a resign on move 0', async () => {
    await ctx.prisma.sparringGame.createMany({
      data: [
        { userId, gameId: 'corridor', startFen: CORRIDOR, moves: ['a1a8'], player: 'white', level: 'l600', ending: 'checkmate', studentMoves: 1, xpEarned: 0 },
        { userId, gameId: 'resign', startFen: START, moves: [], player: 'white', level: 'l1000', ending: 'resigned', studentMoves: 0, xpEarned: 0 },
      ],
    })
    const progress = await trail()
    const all = progress.phases.flatMap((p) => p.steps)
    expect(all.find((s) => s.key === 'first-game')).toMatchObject({ done: false, current: 0 })
    expect(all.find((s) => s.key === 'beat-clara')).toMatchObject({ done: false, current: 0 })
    expect(progress.started).toBe(false)
  })
})
