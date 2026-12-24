import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { studyDayStart, type LessonPawn, type Notebook } from '@chess-openings/domain'
import type { PrismaService } from '../src/infrastructure/prisma.service'
import { createTestApp, resetDatabase } from './setup-app'

const PERFECT_RUN = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }
const DAY_MS = 86_400_000
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const MIGRATION = resolve(__dirname, '../../../prisma/migrations/20261224050306_peao_da_licao/migration.sql')

describe("The lesson's pawn (e2e)", () => {
  let app: INestApplication
  let prisma: PrismaService
  let token: string
  let userId: string

  beforeAll(async () => {
    ;({ app, prisma } = await createTestApp())
  })

  afterAll(() => app.close())

  beforeEach(async () => {
    await resetDatabase(prisma)
    const { body } = await http().post('/api/auth/register').send({ email: 'student@example.com', password: 'securepass123' })
    token = body.token
    userId = body.user.id
  })

  const http = () => request(app.getHttpServer())
  const get = (path: string) => http().get(path).set('Authorization', `Bearer ${token}`)
  const play = async (exerciseId: string, run: Record<string, unknown> = PERFECT_RUN) =>
    (await http().post(`/api/progress/${exerciseId}`).set('Authorization', `Bearer ${token}`).send({ attemptId: randomUUID(), ...run }).expect(201)).body

  // A course of three lessons, each with its theory, its line and two cards.
  async function course(data: { name: string; slug: string; isTutorial?: boolean; family?: string; style?: 'TACTICAL' | 'BALANCED' }, opponentOpens = false) {
    const opening = await prisma.opening.create({
      data: {
        ...data,
        lessons: {
          create: [1, 2, 3].map((order) => ({
            title: `Lesson ${order}`,
            order,
            exercises: {
              create: [
                { title: 'Theory', type: 'THEORY' as const },
                { title: 'Line', type: 'PRACTICE' as const, moves: { create: { san: 'e4', fen: AFTER_E4, isOpponentResponse: opponentOpens } } },
                { title: 'Trap', type: 'PRACTICE' as const, cardKind: 'TRAP' as const },
              ],
            },
          })),
        },
      },
      include: { lessons: { orderBy: { order: 'asc' }, include: { exercises: true } } },
    })
    const idOf = (lesson: number, title: string) => opening.lessons[lesson - 1].exercises.find((e) => e.title === title)!.id
    return { id: opening.id, line: (n: number) => idOf(n, 'Line'), trap: (n: number) => idOf(n, 'Trap'), theory: (n: number) => idOf(n, 'Theory') }
  }

  const schedule = (exerciseId: string, interval: number, daysFromNow: number) =>
    prisma.userProgress.updateMany({ where: { userId, exerciseId }, data: { interval, nextReview: new Date(Date.now() + daysFromNow * DAY_MS) } })

  const brief = (pawns: LessonPawn[]) => pawns.map(({ rank, due, litSquare, canWalk }) => ({ rank, due, litSquare, canWalk }))
  const home = { rank: 2, due: false, litSquare: null, canWalk: false }

  it('leaves home on the first run and becomes a queen by being remembered on its days', async () => {
    const italian = await course({ name: 'Italian Game', slug: 'italian-game' })
    const line = italian.line(1)

    expect((await play(line)).pawn).toEqual({ from: 2, to: 5, daysAway: null })
    // Again on the same day: it already walked.
    expect((await play(line)).pawn).toEqual({ from: 5, to: 5, daysAway: null })
    await schedule(line, 1, -0.4)
    expect((await play(line)).pawn).toMatchObject({ from: 5, to: 6 })
    await schedule(line, 6, -0.4)
    expect((await play(line)).pawn).toMatchObject({ from: 6, to: 7 })
    await schedule(line, 16, -0.4)
    expect((await play(line, { ...PERFECT_RUN, mistakes: 4 })).pawn).toMatchObject({ from: 7, to: 7 })
    await schedule(line, 16, -0.4)
    expect((await play(line)).pawn).toMatchObject({ from: 7, to: 8 })

    const history = await prisma.practiceSubmission.findMany({ where: { userId }, orderBy: { createdAt: 'asc' }, select: { rank: true } })
    expect(history.map((run) => run.rank)).toEqual([5, 5, 6, 7, 7, 8])
    expect(await prisma.userProgress.findFirst({ where: { exerciseId: line } })).toMatchObject({ rank: 8 })
  })

  it('holds the pawn on the seventh when the line comes back the day after it was played', async () => {
    const italian = await course({ name: 'Italian Game', slug: 'italian-game' })
    const line = italian.line(1)
    await play(line)
    // What a game that left the book does: the date changes, the interval and the last practice stay.
    const practised = (days: number) =>
      prisma.userProgress.updateMany({ where: { userId, exerciseId: line }, data: { rank: 7, interval: 30, repetitions: 4, nextReview: new Date(Date.now() - 60_000), leftBookAt: new Date(), updatedAt: new Date(Date.now() - days * DAY_MS) } })
    const lit = async () => ((await get('/api/openings/italian-game')).body.notebook as Notebook).pawns[0].litSquare

    await practised(1)
    expect(await lit()).toBe(7)
    expect((await play(line)).pawn).toEqual({ from: 7, to: 7, daysAway: 1 })

    await practised(14)
    expect(await lit()).toBe(8)
    expect((await play(line)).pawn).toEqual({ from: 7, to: 8, daysAway: 14 })
  })

  it('costs nothing to train the line five days before its day', async () => {
    const italian = await course({ name: 'Italian Game', slug: 'italian-game' })
    const line = italian.line(1)
    await play(line)
    await prisma.userProgress.updateMany({ where: { userId, exerciseId: line }, data: { rank: 7, interval: 16, repetitions: 3, easinessFactor: 2.5, nextReview: new Date(Date.now() - 60_000), updatedAt: new Date(Date.now() - 5 * DAY_MS) } })

    expect(await play(line)).toMatchObject({ pawn: { from: 7, to: 8, daysAway: 16 }, intervalDays: 40 })
  })

  it('answers a resend with the same walk', async () => {
    const italian = await course({ name: 'Italian Game', slug: 'italian-game' })
    const attemptId = randomUUID()
    const first = await play(italian.line(1), { ...PERFECT_RUN, attemptId })
    const again = await play(italian.line(1), { ...PERFECT_RUN, attemptId })

    expect(again.pawn).toEqual(first.pawn)
    expect(await prisma.userProgress.count()).toBe(1)
  })

  it('gives no pawn to a card, to the theory or to a tutorial', async () => {
    const italian = await course({ name: 'Italian Game', slug: 'italian-game' })
    const rules = await course({ name: 'Rules', slug: 'rules', isTutorial: true })

    for (const id of [italian.trap(1), italian.theory(1), rules.line(1)]) expect((await play(id)).pawn).toBeNull()
    expect((await get('/api/openings/italian-game')).body.notebook.pawns.every((p: LessonPawn) => p.rank === 2)).toBe(true)
    expect((await get('/api/openings/rules')).body.notebook).toBeNull()
  })

  it('tells the lesson which of its exercises this student has already played', async () => {
    const italian = await course({ name: 'Italian Game', slug: 'italian-game' })
    await play(italian.trap(1))
    const lesson = await prisma.lesson.findFirstOrThrow({ where: { openingId: italian.id, order: 1 } })
    const { body } = await get(`/api/lessons/${lesson.id}`).expect(200)
    const played = Object.fromEntries(body.exercises.map((e: { title: string; played: boolean }) => [e.title, e.played]))
    expect(played).toEqual({ Theory: false, Line: false, Trap: true })
  })

  it('draws the course as a board: the square, the day of the return and what can walk today', async () => {
    const italian = await course({ name: 'Italian Game', slug: 'italian-game' })
    await play(italian.line(1))
    await play(italian.line(2))
    await schedule(italian.line(2), 1, -1)

    const { notebook } = (await get('/api/openings/italian-game').expect(200)).body as { notebook: Notebook }

    expect(notebook).toMatchObject({ slug: 'italian-game', name: 'Italian Game', side: 'white', count: { queens: 0, onTheWay: 2, canWalk: 1 } })
    expect(brief(notebook.pawns)).toEqual([
      { rank: 5, due: false, litSquare: null, canWalk: false },
      { rank: 5, due: true, litSquare: 6, canWalk: true },
      home,
    ])
    expect(notebook.pawns.map((p) => p.nextReview !== null)).toEqual([true, true, false])
  })

  it('shows every pawn at home to a visitor, black ones in a course of Black', async () => {
    await course({ name: 'Caro-Kann', slug: 'caro-kann' }, true)

    const { notebook } = (await http().get('/api/openings/caro-kann').expect(200)).body

    expect(notebook.side).toBe('black')
    expect(brief(notebook.pawns)).toEqual([home, home, home])
  })

  it('says a pawn is due exactly when its line is in the review queue', async () => {
    const calm = await course({ name: 'Bishop — Equilibrado', slug: 'bishop-calm', family: 'bishop', style: 'BALANCED' })
    const sharp = await course({ name: 'Bishop — Tático', slug: 'bishop-sharp', family: 'bishop', style: 'TACTICAL' })
    await course({ name: 'French Defence', slug: 'french-defence' })
    for (const { line } of [calm, sharp]) {
      await play(line(1))
      await schedule(line(1), 1, -1)
    }
    await prisma.userOpeningChoice.create({ data: { userId, family: 'bishop', style: 'TACTICAL' } })

    const notebooks: Notebook[] = (await get('/api/progress/notebooks').expect(200)).body
    const queue: { daysAway: number; exercise: { cardKind: string | null } }[] = (await get('/api/progress/reviews/due')).body
    const offPath: Notebook = (await get('/api/openings/bishop-calm')).body.notebook

    // One book per family, the path the student follows, and no course never opened.
    expect(notebooks.map((n) => [n.slug, n.name])).toEqual([['bishop-sharp', 'Bishop']])
    expect(notebooks[0].pawns.filter((p) => p.due)).toHaveLength(queue.filter((row) => row.exercise.cardKind === null).length)
    // An interval of one day, late by another: a late review earns nothing.
    expect(queue.map((row) => row.daysAway)).toEqual(queue.map(() => 1))
    // The pawn of the other path keeps its square and asks for nothing.
    expect(brief(offPath.pawns)[0]).toEqual({ rank: 5, due: false, litSquare: null, canWalk: false })
  })

  it('tells the day: each pawn from where it woke up to where it is, and what tomorrow brings', async () => {
    const italian = await course({ name: 'Italian Game', slug: 'italian-game' })
    // Yesterday the first two lines left home; today the first is remembered and the third starts.
    for (const n of [1, 2]) await play(italian.line(n))
    await prisma.practiceSubmission.updateMany({ where: { userId }, data: { createdAt: new Date(Date.now() - DAY_MS) } })
    await schedule(italian.line(1), 1, -1)
    await schedule(italian.line(2), 1, 3)
    await play(italian.line(1))
    await play(italian.line(3), { ...PERFECT_RUN, revealedMoves: 1 })
    await play(italian.line(3))
    // Played before its day: it stays, so the day does not mention it.
    await play(italian.line(2))
    await play(italian.trap(1))

    const { body } = await get('/api/progress/day').expect(200)

    expect(body.walks.map((w: { order: number; from: number; to: number }) => [w.order, w.from, w.to])).toEqual([[1, 5, 6], [3, 2, 5]])
    expect(body.walks[0]).toMatchObject({ slug: 'italian-game', name: 'Italian Game', side: 'white', title: 'Lesson 1' })
    // The third line and the trap card, both new: they come back tomorrow.
    expect(body.backTomorrow).toBeGreaterThanOrEqual(2)
    await http().get('/api/progress/day').expect(401)
  })

  // Whoever studies in the evening gets the line back in the small hours, not at midnight sharp.
  it('counts what comes back at any hour of tomorrow, and nothing of the day after', async () => {
    const italian = await course({ name: 'Italian Game', slug: 'italian-game' })
    const dueAt = (n: number, nextReview: Date) => prisma.userProgress.updateMany({ where: { userId, exerciseId: italian.line(n) }, data: { nextReview } })
    for (const n of [1, 2, 3]) await play(italian.line(n))
    await dueAt(1, studyDayStart(new Date(), 1))
    await dueAt(2, new Date(studyDayStart(new Date(), 1).getTime() + 7 * 3_600_000))
    await dueAt(3, studyDayStart(new Date(), 2))

    const { body } = await get('/api/progress/day').expect(200)

    expect(body.backTomorrow).toBe(2)
  })

  it('GET /api/progress/notebooks without a token → 401', () => http().get('/api/progress/notebooks').expect(401))

  describe('migration', () => {
    const runMigration = async () => {
      const statements = readFileSync(MIGRATION, 'utf8')
        .split(/;\s*$/m)
        .map((sql) => sql.replace(/^--.*$/gm, '').trim())
        .filter(Boolean)
      for (const sql of statements) await prisma.$executeRawUnsafe(sql)
    }

    it('gives old students the pawns and the record they had earned, and can run twice', async () => {
      const italian = await course({ name: 'Italian Game', slug: 'italian-game' })
      const french = await course({ name: 'French Defence', slug: 'french-defence' })
      const rules = await course({ name: 'Rules', slug: 'rules', isTutorial: true })
      const row = (exerciseId: string, interval: number, repetitions: number) => prisma.userProgress.create({ data: { userId, exerciseId, interval, repetitions } })
      await row(italian.line(1), 45, 4)
      await row(italian.line(2), 6, 2)
      await row(italian.line(3), 1, 1)
      // Never got through it.
      await row(french.line(1), 1, 0)
      // Forgotten now, but it had reached 16 days.
      await row(french.line(2), 1, 0)
      // A pawn that walked since: the migration never takes a square away.
      await row(french.line(3), 1, 1)
      await prisma.userProgress.updateMany({ where: { exerciseId: french.line(3) }, data: { rank: 7 } })
      await row(rules.line(1), 45, 4)
      const day = (n: number) => new Date(Date.UTC(2026, 11, n, 15))
      const run = (exerciseId: string, n: number, intervalDays: number, quality = 5) =>
        prisma.practiceSubmission.create({ data: { userId, exerciseId, attemptId: randomUUID(), quality, xpEarned: 0, intervalDays, createdAt: day(n) } })
      await run(french.line(2), 1, 16)
      await run(french.line(1), 2, 1, 1)
      await run(french.line(1), 3, 1, 1)
      await run(french.line(1), 10, 1, 1)
      await prisma.user.update({ where: { id: userId }, data: { streak: 1 } })
      const before = await prisma.userProgress.findMany({ orderBy: { id: 'asc' }, select: { updatedAt: true, nextReview: true } })

      await runMigration()
      await runMigration()

      const rankOf = async (exerciseId: string) => (await prisma.userProgress.findFirstOrThrow({ where: { exerciseId } })).rank
      expect(await Promise.all([1, 2, 3].map((n) => rankOf(italian.line(n))))).toEqual([8, 6, 5])
      expect(await Promise.all([1, 2, 3].map((n) => rankOf(french.line(n))))).toEqual([4, 7, 7])
      expect(await rankOf(rules.line(1))).toBe(4)
      expect(await prisma.userProgress.findMany({ orderBy: { id: 'asc' }, select: { updatedAt: true, nextReview: true } })).toEqual(before)
      expect(await prisma.user.findUnique({ where: { id: userId } })).toMatchObject({ bestStreak: 3, streak: 1 })
    })

    it('takes the record from a run of days already rewarded', async () => {
      await prisma.user.update({ where: { id: userId }, data: { streak: 2, achievements: { create: [{ key: 'streak-3' }, { key: 'streak-7' }] } } })
      await runMigration()
      expect(await prisma.user.findUnique({ where: { id: userId } })).toMatchObject({ bestStreak: 7 })
    })
  })
})
