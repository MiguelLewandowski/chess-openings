import { randomUUID } from 'node:crypto'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import type { PrismaService } from '../src/infrastructure/prisma.service'
import { createTestApp, resetDatabase } from './setup-app'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
const FOOLS_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4']
const DAY_MS = 86_400_000
const daysAgo = (n: number) => new Date(Date.now() - n * DAY_MS)

describe('The record of the profile (e2e)', () => {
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
    const { body } = await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'student@example.com', password: 'securepass123' })
    token = body.token
    userId = body.user.id
  })

  const record = async () => (await request(app.getHttpServer()).get('/api/progress/record').set('Authorization', `Bearer ${token}`).expect(200)).body

  async function line(): Promise<{ lessonId: string; exerciseId: string }> {
    const lesson = await prisma.lesson.create({
      data: { title: 'The Italian', order: 1, opening: { create: { name: 'Italian Game', slug: 'italian-game' } }, exercises: { create: { title: 'Line', type: 'PRACTICE' } } },
      include: { exercises: true },
    })
    const exerciseId = lesson.exercises[0].id
    const first = await prisma.move.create({ data: { exerciseId, san: 'e4', fen: AFTER_E4, isOpponentResponse: false } })
    await prisma.move.create({ data: { exerciseId, parentId: first.id, san: 'e5', fen: AFTER_E5, isOpponentResponse: true } })
    return { lessonId: lesson.id, exerciseId }
  }

  const runs = (exerciseId: string, ranks: [number | null, number][]) =>
    prisma.practiceSubmission.createMany({
      data: ranks.map(([rank, days]) => ({ userId, attemptId: randomUUID(), exerciseId, quality: 5, xpEarned: 0, rank, createdAt: daysAgo(days) })),
    })

  const game = (data: Partial<{ hints: number; player: string; createdAt: Date; level: string }>) =>
    prisma.sparringGame.create({
      data: { userId, gameId: randomUUID(), startFen: START, moves: FOOLS_MATE, player: 'black', level: 'l400', ending: 'checkmate', studentMoves: 12, xpEarned: 0, hints: 0, undos: 0, evalShown: false, ...data },
    })

  it('needs a session', async () => {
    await request(app.getHttpServer()).get('/api/progress/record').expect(401)
  })

  it('is empty on the first day', async () => {
    expect(await record()).toEqual({ strength: { rating: null, ratedAttempts: 0, monthAgo: null }, marks: { queen: null, mistake: null, mate: null } })
  })

  it('compares the puzzle rating with 30 days ago', async () => {
    const puzzle = await prisma.puzzle.create({ data: { lichessId: 'p1', fen: START, moves: 'e2e4 e7e5', rating: 800, band: 16, themes: [] } })
    const attempt = (days: number, ratingAfter: number, rated = true) => ({
      userId, attemptId: randomUUID(), puzzleId: puzzle.id, result: 'solved', rated, ratingBefore: 800, ratingAfter, xpEarned: 0, source: 'adaptive', createdAt: daysAgo(days),
    })
    await prisma.puzzleProfile.create({ data: { userId, rating: 1034, ratedAttempts: 13 } })
    await prisma.puzzleAttempt.createMany({ data: [...Array.from({ length: 9 }, (_, i) => attempt(60 - i, 850)), attempt(20, 1034)] })
    expect((await record()).strength).toEqual({ rating: 1034, ratedAttempts: 13, monthAgo: null })

    await prisma.puzzleAttempt.createMany({ data: [attempt(31, 960), attempt(30.5, 999, false)] })
    expect((await record()).strength).toEqual({ rating: 1034, ratedAttempts: 13, monthAgo: 960 })
  })

  it('dates the first queen by the practice that took the pawn there, on the last position of its line', async () => {
    const { exerciseId, lessonId } = await line()
    await prisma.userProgress.create({ data: { userId, exerciseId, rank: 8, nextReview: new Date() } })
    await runs(exerciseId, [[7, 20], [8, 8], [8, 1]])

    const { queen } = (await record()).marks

    expect(queen).toMatchObject({ lessonId, lessonTitle: 'The Italian', name: 'Italian Game', position: { fen: AFTER_E5, side: 'white', move: { from: 'e7', to: 'e5' } } })
    expect(new Date(queen.at).toDateString()).toBe(daysAgo(8).toDateString())
  })

  it('keeps a queen from before the days were kept, with no day', async () => {
    const { exerciseId } = await line()
    await prisma.userProgress.create({ data: { userId, exerciseId, rank: 8, nextReview: new Date() } })
    await runs(exerciseId, [[null, 20], [8, 1]])
    expect((await record()).marks.queen).toMatchObject({ at: null, name: 'Italian Game' })
  })

  it('keeps the first mistake answered right, on the board after the right move', async () => {
    const mistake = await prisma.gameMistake.create({
      data: { userId, platform: 'lichess', gameId: 'g', ply: 0, fen: START, playedMove: 'f2f3', playedSan: 'f3', bestMove: 'e2e4', bestSan: 'e4', kind: 'inaccuracy' },
    })
    const answer = (result: string, days: number) => ({ userId, attemptId: randomUUID(), mistakeId: mistake.id, result, quality: 5, xpEarned: 0, createdAt: daysAgo(days) })
    await prisma.gameMistakeAttempt.create({ data: answer('failed', 5) })
    expect((await record()).marks.mistake).toBeNull()

    await prisma.gameMistakeAttempt.create({ data: answer('solved', 3) })
    const { mistake: mark } = (await record()).marks
    expect(mark).toMatchObject({ played: 'f3', best: 'e4', position: { side: 'white', move: { from: 'e2', to: 'e4' } } })
    expect(mark.position.fen.split(' ')[0]).toBe(AFTER_E4.split(' ')[0])
  })

  it('keeps the first mate given without help', async () => {
    await game({ player: 'white', createdAt: daysAgo(9) })
    await game({ hints: 2, createdAt: daysAgo(8) })
    expect((await record()).marks.mate).toBeNull()

    await game({ level: 'l800', createdAt: daysAgo(4) })
    await game({ level: 'l1000', createdAt: daysAgo(2) })
    expect((await record()).marks.mate).toMatchObject({ level: 'l800', position: { side: 'black', move: { from: 'd8', to: 'h4' } } })
  })
})
