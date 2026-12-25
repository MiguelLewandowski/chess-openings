import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import type { PrismaService } from '../src/infrastructure/prisma.service'
import { createTestApp, resetDatabase } from './setup-app'

const PERFECT_RUN = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }
const PASSWORD = 'securepass123'
const DAY_MS = 86_400_000
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

interface Account {
  id: string
  token: string
}

describe('Signing in to an account while browsing as a guest (e2e)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let exerciseIds: string[]
  let puzzleIds: string[]

  beforeAll(async () => {
    ;({ app, prisma } = await createTestApp())
    // One open port for the suite: supertest otherwise opens and closes one per request, and the
    // simultaneous ones would cut each other off.
    await app.listen(0)
  })

  afterAll(() => app.close())

  beforeEach(async () => {
    await resetDatabase(prisma)
    const opening = await prisma.opening.create({
      data: {
        name: 'Italian Game',
        slug: 'italian-game',
        styleTags: [],
        lessons: { create: { title: 'Giuoco Piano', order: 1, exercises: { create: Array.from({ length: 12 }, (_, i) => ({ title: `Practice ${i}` })) } } },
      },
      include: { lessons: { include: { exercises: true } } },
    })
    exerciseIds = opening.lessons[0].exercises.map((e) => e.id)
    puzzleIds = await Promise.all(
      ['p1', 'p2'].map(async (lichessId) => (await prisma.puzzle.create({ data: { lichessId, fen: START, moves: 'e2e4 e7e5', rating: 800, band: 16, themes: ['fork'] } })).id),
    )
  })

  const http = () => app.getHttpServer()

  async function guest(): Promise<Account> {
    const { body } = await request(http()).post('/api/auth/guest').expect(201)
    return { id: body.user.id, token: body.token }
  }

  async function account(): Promise<Account> {
    const { body } = await request(http()).post('/api/auth/register').send({ email: 'ana@example.com', password: PASSWORD }).expect(201)
    return { id: body.user.id, token: body.token }
  }

  const signIn = (from: Account) =>
    request(http()).post('/api/auth/login').set('Authorization', `Bearer ${from.token}`).send({ email: 'ana@example.com', password: PASSWORD })

  const practice = (who: Account, exerciseId: string) =>
    request(http())
      .post(`/api/progress/${exerciseId}`)
      .set('Authorization', `Bearer ${who.token}`)
      .send({ ...PERFECT_RUN, attemptId: randomUUID() })

  const mistake = (gameId: string) => ({
    platform: 'lichess',
    gameId,
    ply: 4,
    fen: START,
    playedMove: 'e2e4',
    playedSan: 'e4',
    bestMove: 'd2d4',
    bestSan: 'd4',
    kind: 'inaccuracy',
  })

  // One row of everything a guest can leave behind.
  async function fill(userId: string): Promise<void> {
    const now = new Date()
    await prisma.userProgress.create({ data: { userId, exerciseId: exerciseIds[0], rank: 6 } })
    await prisma.practiceSubmission.create({ data: { userId, exerciseId: exerciseIds[0], attemptId: randomUUID(), rank: 6, quality: 5, xpEarned: 15, missedMoves: [{ move: 1, fen: START, expected: 'e4', played: 'd4' }], seconds: 30, path: 'e4 e5', shown: ['e4 c5'] } })
    await prisma.puzzleProfile.create({ data: { userId, rating: 912, ratedAttempts: 1, rushBest: 9 } })
    await prisma.puzzleServe.create({ data: { userId, puzzleId: puzzleIds[0] } })
    await prisma.puzzleAttempt.create({
      data: { userId, attemptId: randomUUID(), puzzleId: puzzleIds[0], result: 'solved', rated: true, ratingBefore: 880, ratingAfter: 912, xpEarned: 3, source: 'adaptive' },
    })
    await prisma.puzzleRushRun.create({ data: { userId, finishedAt: now, score: 9, best: 9, newBest: true, xpEarned: 2 } })
    await prisma.sparringGame.create({
      data: { userId, gameId: randomUUID(), startFen: START, moves: ['e2e4'], player: 'white', ending: 'checkmate', studentMoves: 20, xpEarned: 5 },
    })
    await prisma.coordinateRound.create({
      data: { userId, roundId: randomUUID(), kind: 'full', mode: 'find', side: 'white', correct: 9, total: 10, bestCombo: 5, xpEarned: 3 },
    })
    await prisma.pomodoroSession.create({ data: { userId, startedAt: new Date(now.getTime() - 25 * 60_000), endedAt: now, xpEarned: 5 } })
    await prisma.gameMistake.create({
      data: { userId, ...mistake('g1'), attempts: { create: { userId, attemptId: randomUUID(), result: 'solved', quality: 5, xpEarned: 3 } } },
    })
    await prisma.safetyCard.create({
      data: { userId, puzzleId: puzzleIds[0], kind: 'win', attempts: { create: { userId, attemptId: randomUUID(), result: 'solved', quality: 5, xpEarned: 3 } } },
    })
    await prisma.repertoireMove.create({
      data: {
        userId, color: 'black', positionKey: 'after d4', nextKey: 'after d4 d5', line: 'd4', san: 'd5', source: 'SUGGESTED', nextReview: now,
        attempts: { create: { userId, attemptId: randomUUID(), result: 'solved', quality: 5, xpEarned: 3 } },
      },
    })
    await prisma.userAchievement.create({ data: { userId, key: 'first-lesson' } })
    await prisma.userOpeningChoice.create({ data: { userId, family: 'bispo', style: 'TACTICAL' } })
    await prisma.courseAccess.create({ data: { userId, course: 'bispo', source: 'ADMIN' } })
    await prisma.courseRequest.create({
      data: { userId, family: 'Pirc', familyKey: 'pirc', color: 'black', platform: 'lichess', language: 'pt', requester: `user:${userId}`, day: '2026-12-24' },
    })
    await prisma.user.update({
      where: { id: userId },
      data: { xp: 36, dailyXp: 36, dailyXpDate: now, dailyGoal: 30, streak: 1, lastStudyDate: now, bestStreak: 4, frozenDays: ['2026-12-20'], styleArchetype: 'tactical', ratingBand: 'FROM_1400', ratingBandSource: 'CHOSEN' },
    })
  }

  const belongings = (userId: string) =>
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        xp: true,
        dailyXp: true,
        dailyXpDate: true,
        dailyGoal: true,
        streak: true,
        lastStudyDate: true,
        bestStreak: true,
        frozenDays: true,
        styleArchetype: true,
        ratingBand: true,
        ratingBandSource: true,
        puzzleProfile: { select: { rating: true, ratedAttempts: true, rushBest: true } },
        progress: { select: { id: true, nextReview: true, rank: true } },
        practiceSubmissions: { select: { id: true, rank: true, missedMoves: true, seconds: true, path: true, shown: true } },
        puzzleServes: { select: { puzzleId: true } },
        puzzleAttempts: { select: { id: true } },
        puzzleRushRuns: { select: { id: true, score: true } },
        sparringGames: { select: { id: true } },
        coordinateRounds: { select: { id: true } },
        pomodoros: { select: { id: true } },
        gameMistakes: { select: { id: true, attempts: { select: { id: true } } } },
        gameMistakeAttempts: { select: { id: true } },
        safetyCards: { select: { id: true, attempts: { select: { id: true } } } },
        safetyAttempts: { select: { id: true } },
        repertoireMoves: { select: { id: true, san: true, line: true, attempts: { select: { id: true } } } },
        repertoireAttempts: { select: { id: true } },
        achievements: { select: { key: true, unlockedAt: true } },
        openingChoices: { select: { family: true, style: true } },
        courseAccesses: { select: { id: true } },
        courseRequests: { select: { id: true } },
      },
    })

  it('hands an empty account everything the guest did, item by item', async () => {
    const ana = await account()
    const visitor = await guest()
    await fill(visitor.id)
    const before = await belongings(visitor.id)
    // The list above is what proves the merge: an empty relation in it would prove nothing.
    for (const [name, rows] of Object.entries(before)) if (Array.isArray(rows)) expect([name, rows.length]).toEqual([name, 1])

    await signIn(visitor).expect(200)

    expect(await belongings(ana.id)).toEqual(before)
    expect(await prisma.user.findUnique({ where: { id: visitor.id } })).toBeNull()
  })

  it('adds the guest to an account that already has its own history, without duplicates', async () => {
    const ana = await account()
    const visitor = await guest()
    await fill(ana.id)
    await fill(visitor.id)
    // The same answer sent as a guest and again after signing in: one of the two stays.
    const attemptId = randomUUID()
    for (const userId of [ana.id, visitor.id]) {
      await prisma.practiceSubmission.create({ data: { userId, exerciseId: exerciseIds[1], attemptId, quality: 5, xpEarned: 0 } })
    }
    // The guest answered the shared mistake last, so its next date is the one that counts.
    const nextReview = new Date(Date.now() + 9 * DAY_MS)
    await prisma.gameMistake.updateMany({ where: { userId: visitor.id }, data: { nextReview, interval: 9 } })

    await signIn(visitor).expect(200)

    const merged = await belongings(ana.id)
    expect(merged).toMatchObject({ xp: 72, dailyXp: 72, streak: 1, puzzleProfile: { rating: 912, rushBest: 9 } })
    expect(merged.practiceSubmissions).toHaveLength(3)
    expect(merged.practiceSubmissions.filter((run) => run.missedMoves !== null && run.seconds === 30 && run.path === 'e4 e5' && isDeepStrictEqual(run.shown, ['e4 c5']))).toHaveLength(2)
    expect(merged.puzzleAttempts).toHaveLength(2)
    expect(merged.puzzleRushRuns).toHaveLength(2)
    expect(merged.sparringGames).toHaveLength(2)
    expect(merged.coordinateRounds).toHaveLength(2)
    expect(merged.achievements).toHaveLength(1)
    expect(merged.gameMistakes).toHaveLength(1)
    expect(merged.gameMistakes[0].attempts).toHaveLength(2)
    expect(merged.safetyCards).toHaveLength(1)
    expect(merged.safetyCards[0].attempts).toHaveLength(2)
    expect(await prisma.gameMistake.findFirst({ where: { userId: ana.id } })).toMatchObject({ interval: 9, nextReview })
  })

  it('keeps one move for each position of the repertoire: the last one chosen', async () => {
    const ana = await account()
    const visitor = await guest()
    await fill(ana.id)
    await fill(visitor.id)
    const chosenAt = new Date(Date.now() + 60_000)
    const nextReview = new Date(Date.now() + DAY_MS)
    await prisma.repertoireMove.updateMany({ where: { userId: visitor.id }, data: { san: 'Nf6', nextKey: 'after d4 Nf6', chosenAt, nextReview } })

    await signIn(visitor).expect(200)

    const moves = await prisma.repertoireMove.findMany({ where: { userId: ana.id }, include: { attempts: true } })
    expect(moves).toMatchObject([{ san: 'Nf6', nextKey: 'after d4 Nf6', chosenAt, nextReview }])
    expect(moves[0].attempts).toHaveLength(2)
  })

  it("keeps the account's pawn when the guest's schedule wins", async () => {
    const ana = await account()
    const visitor = await guest()
    const updatedAt = new Date(Date.now() - 5 * DAY_MS)
    await prisma.userProgress.create({ data: { userId: ana.id, exerciseId: exerciseIds[0], rank: 8, interval: 45, updatedAt } })
    await practice(visitor, exerciseIds[0]).expect(201)
    // Creating the account is not a practice: the days the line was away count from the real one.
    const practised = new Date(Date.now() - 2 * DAY_MS)
    await prisma.userProgress.updateMany({ where: { userId: visitor.id }, data: { updatedAt: practised } })

    await signIn(visitor).expect(200)

    expect(await prisma.userProgress.findMany({ where: { userId: ana.id } })).toMatchObject([{ rank: 8, interval: 1, updatedAt: practised }])
  })

  it('keeps the streak over a day off, and the record', async () => {
    const ana = await account()
    await prisma.user.update({ where: { id: ana.id }, data: { streak: 30, bestStreak: 40, lastStudyDate: new Date(Date.now() - 2 * DAY_MS) } })
    const visitor = await guest()
    await practice(visitor, exerciseIds[0]).expect(201)

    const res = await signIn(visitor).expect(200)

    expect(res.body.user.streak).toBe(31)
    expect(await prisma.user.findUnique({ where: { id: ana.id } })).toMatchObject({ streak: 31, bestStreak: 40, frozenDays: [expect.any(String)] })
  })

  it('shows on /auth/me the streak a day off is holding', async () => {
    const ana = await account()
    await prisma.user.update({ where: { id: ana.id }, data: { streak: 30, bestStreak: 40, lastStudyDate: new Date(Date.now() - 2 * DAY_MS) } })
    const me = await request(http()).get('/api/auth/me').set('Authorization', `Bearer ${ana.token}`).expect(200)
    expect(me.body.streak).toBe(30)
  })

  it('loses no XP earned on the account in another tab meanwhile', async () => {
    const ana = await account()
    const visitor = await guest()
    await practice(visitor, exerciseIds[0]).expect(201)

    const runs = exerciseIds.slice(1, 9).map((id) => practice(ana, id).then((r) => r.status))
    const [login, ...statuses] = await Promise.all([signIn(visitor).then((r) => r.status), ...runs])

    expect(login).toBe(200)
    expect(statuses.every((s) => s === 201)).toBe(true)
    const paid = await prisma.practiceSubmission.aggregate({ where: { userId: ana.id }, _sum: { xpEarned: true }, _count: true })
    expect(paid._count).toBe(9)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: ana.id } })).xp).toBe(paid._sum.xpEarned)
  })

  it('answers two sign-ins at once, merging once', async () => {
    await account()
    const visitor = await guest()
    await practice(visitor, exerciseIds[0]).expect(201)

    const both = await Promise.all([signIn(visitor), signIn(visitor)])

    expect(both.map((r) => [r.status, r.body.user.xp])).toEqual([
      [200, 15],
      [200, 15],
    ])
  })
})
