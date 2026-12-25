import request from 'supertest'
import { randomUUID } from 'node:crypto'
import { Chess } from 'chess.js'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
// Queen, rooks, bishop and two pawns against a king and two pawns, and a mate from there.
const FIRST_WIN = '4k3/3pp3/8/8/8/8/3PP3/R2QKB1R w KQ - 0 1'
const FIRST_WIN_MATE = ['d1c1', 'e8d8', 'a1a8']
// Fool's mate: Black mates on move 2.
const FOOLS_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4']

// A legal game of `plies` half-moves that has not ended: always the first legal move that does
// not repeat a position, so no draw by repetition comes in the way.
function quietGame(plies: number, startFen = START): string[] {
  const game = new Chess(startFen)
  const seen = new Set<string>()
  const moves: string[] = []
  for (let i = 0; i < plies; i++) {
    const next = game.moves({ verbose: true }).find((m) => {
      const probe = new Chess(game.fen())
      probe.move(m)
      return !probe.isGameOver() && !seen.has(probe.fen().split(' ').slice(0, 4).join(' '))
    })
    if (!next) throw new Error('No quiet move')
    game.move(next)
    seen.add(game.fen().split(' ').slice(0, 4).join(' '))
    moves.push(next.from + next.to + (next.promotion ?? ''))
  }
  return moves
}

describe('SparringController (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let auth: string

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    const register = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'player@example.com', password: 'securepass123', name: 'Player' })
    auth = `Bearer ${register.body.token}`
  })

  afterAll(() => app.close())

  const send = (body: Record<string, unknown>) => request(app.getHttpServer()).post('/api/sparring/games').set('Authorization', auth).send(body)

  it('POST /api/sparring/games without token → 401', async () => {
    const res = await request(app.getHttpServer()).post('/api/sparring/games').send({})
    expect(res.status).toBe(401)
  })

  it('pays a full game once, whatever the result', async () => {
    const game = { gameId: randomUUID(), startFen: START, moves: quietGame(20), player: 'white', resigned: true, level: 'l400' }

    const first = await send(game)
    const again = await send(game)

    expect(first.status).toBe(200)
    expect(first.body).toMatchObject({ counted: true, xpEarned: 5, reason: null, today: { dailyGoal: { xp: 5 } } })
    // Given up on move 10: practice, not the mark of a first game.
    expect(first.body.newAchievements).not.toContain('first-game')
    expect(first.body.countsForTrail).toBe(true)
    expect(again.body).toMatchObject({ counted: false, xpEarned: 0, reason: 'duplicate' })
    const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'player@example.com' } })
    expect(user.xp).toBe(5)
    const stored = await ctx.prisma.sparringGame.findMany()
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ ending: 'resigned', studentMoves: 10, level: 'l400' })
  })

  it('marks the first game played on, and keeps the help taken and the lesson it came from', async () => {
    const opening = await ctx.prisma.opening.create({ data: { name: 'Caro-Kann', slug: 'caro-kann', lessons: { create: { title: 'One', order: 1 } } }, include: { lessons: true } })
    const lessonId = opening.lessons[0].id
    const res = await send({ gameId: randomUUID(), startFen: START, moves: quietGame(40), player: 'white', resigned: true, hints: 2, undos: 1, evalShown: true, lessonId })
    expect(res.body.newAchievements).toContain('first-game')
    expect(await ctx.prisma.sparringGame.findFirstOrThrow()).toMatchObject({ hints: 2, undos: 1, evalShown: true, lessonId })

    // A lesson that is gone does not cost the student the game.
    expect((await send({ gameId: randomUUID(), startFen: START, moves: quietGame(20), player: 'white', resigned: true, lessonId: 'gone' })).status).toBe(200)
    expect((await send({ gameId: randomUUID(), startFen: START, moves: quietGame(20), player: 'white', resigned: true, hints: -1 })).status).toBe(400)
  })

  it('pays a mate the student gave, however quick, and its review', async () => {
    const gameId = randomUUID()
    const res = await send({ gameId, startFen: START, moves: FOOLS_MATE, player: 'black', resigned: false })
    expect(res.body).toMatchObject({ counted: true, reason: null, countsForTrail: true })
    expect(res.body.newAchievements).toContain('first-game')

    const review = await request(app.getHttpServer()).post(`/api/sparring/games/${gameId}/review`).set('Authorization', auth)
    expect(review.body).toMatchObject({ counted: true })
  })

  it('pays nothing for a quick mate received, nor for its review', async () => {
    const gameId = randomUUID()
    const res = await send({ gameId, startFen: START, moves: FOOLS_MATE, player: 'white', resigned: false })
    expect(res.body).toMatchObject({ counted: false, xpEarned: 0, reason: 'too-short', countsForTrail: false })

    const review = await request(app.getHttpServer()).post(`/api/sparring/games/${gameId}/review`).set('Authorization', auth)
    expect(review.status).toBe(200)
    expect(review.body).toMatchObject({ counted: false, xpEarned: 0, reason: 'too-short' })
    expect(review.body.newAchievements).not.toContain('first-review')
  })

  it('pays the review of a full game once', async () => {
    const gameId = randomUUID()
    await send({ gameId, startFen: START, moves: quietGame(20), player: 'white', resigned: true })

    const review = await request(app.getHttpServer()).post(`/api/sparring/games/${gameId}/review`).set('Authorization', auth)
    const again = await request(app.getHttpServer()).post(`/api/sparring/games/${gameId}/review`).set('Authorization', auth)

    expect(review.body).toMatchObject({ counted: true, xpEarned: 3 })
    expect(review.body.newAchievements).toContain('first-review')
    expect(again.body).toMatchObject({ counted: false, reason: 'already-reviewed' })
    // The review is study: it counts the day. The game alone does not.
    expect(review.body.today.streak).toBe(1)
    expect(await ctx.prisma.user.findFirst()).toMatchObject({ streak: 1, bestStreak: 1, lastStudyDate: expect.any(Date) })
  })

  it('pays nothing for a game from a position the student never studied', async () => {
    // A rook and king against a lone king: a quick mate anyone could post.
    const odd = '4k3/8/8/8/8/8/8/R3K3 w - - 0 1'
    const game = new Chess(odd)
    const moves: string[] = []
    for (let i = 0; i < 20; i++) {
      const next = game.moves({ verbose: true }).find((m) => {
        const probe = new Chess(game.fen())
        probe.move(m)
        return !probe.isGameOver()
      })
      if (!next) break
      game.move(next)
      moves.push(next.from + next.to)
    }
    const res = await send({ gameId: randomUUID(), startFen: odd, moves, player: 'white', resigned: true })
    expect(res.body).toMatchObject({ counted: false, xpEarned: 0, reason: 'unknown-start' })
  })

  it('stops paying games past the daily limit, under the default daily goal', async () => {
    const results = []
    for (let i = 0; i < 3; i++) {
      results.push((await send({ gameId: randomUUID(), startFen: START, moves: quietGame(20), player: 'white', resigned: true })).body)
    }
    expect(results.map((r) => r.counted)).toEqual([true, true, false])
    expect(results[2].reason).toBe('daily-limit')
  })

  it('brings back tomorrow the studied line the student left, and says why until it is practised again', async () => {
    const board = new Chess()
    const line = ['e4', 'e5', 'Bc4', 'Nf6', 'd3'].map((san, i) => ({ id: `m${i + 1}`, san: board.move(san).san, fen: board.fen(), isOpponentResponse: i % 2 === 1 }))
    const opening = await ctx.prisma.opening.create({ data: { name: 'Bishop', slug: 'bishop', lessons: { create: { title: 'One', order: 1, exercises: { create: { title: 'P', type: 'PRACTICE' } } } } }, include: { lessons: { include: { exercises: true } } } })
    const exerciseId = opening.lessons[0].exercises[0].id
    for (const [i, move] of line.entries())
      await ctx.prisma.move.create({ data: { ...move, exerciseId, parentId: i ? `m${i}` : null, ...(i === 4 && { alternatives: { also: [{ san: 'Nf3', share: 0.2 }], miss: [] } }) } })
    const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'player@example.com' } })
    const later = new Date(Date.now() + 30 * 86_400_000)
    await ctx.prisma.userProgress.create({ data: { userId: user.id, exerciseId, interval: 30, repetitions: 4, nextReview: later } })
    const play = (moves: string[]) => send({ gameId: randomUUID(), startFen: START, moves, player: 'white', resigned: true })

    // As good as the book's move: told, and nothing else.
    const also = await play(['e2e4', 'e7e5', 'f1c4', 'g8f6', 'g1f3'])
    expect(also.body.book).toMatchObject({ kind: 'also', number: 3, played: 'Nf3', book: 'd3', returns: null })
    expect((await ctx.prisma.userProgress.findFirstOrThrow()).nextReview).toEqual(later)

    const left = await play(['e2e4', 'e7e5', 'f1c4', 'g8f6', 'b1c3'])
    expect(left.body.book).toMatchObject({ kind: 'left', ply: 4, number: 3, played: 'Nc3', book: 'd3', lessonOrder: 1 })
    const row = await ctx.prisma.userProgress.findFirstOrThrow()
    expect(row.nextReview.toISOString()).toBe(left.body.book.returns)
    expect(row.nextReview.getTime()).toBeLessThan(Date.now() + 2 * 86_400_000)
    expect(row).toMatchObject({ interval: 30, repetitions: 4, leftBookAt: expect.any(Date) })

    await ctx.prisma.userProgress.updateMany({ data: { nextReview: new Date(Date.now() - 60_000) } })
    const due = () => request(app.getHttpServer()).get('/api/progress/reviews/due').set('Authorization', auth)
    // Practised today: the 30 days of its interval did not go by, and a day is the least it tells.
    expect((await due()).body[0]).toMatchObject({ leftBook: true, daysAway: 1 })
    await request(app.getHttpServer()).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send({ mistakes: 0, pieceHints: 0, revealedMoves: 0 })
    expect(await ctx.prisma.userProgress.findFirstOrThrow()).toMatchObject({ leftBookAt: null })
  })

  it('refuses illegal moves and a game that has not ended', async () => {
    const illegal = await send({ gameId: randomUUID(), startFen: START, moves: ['e2e5'], player: 'white', resigned: true })
    const unfinished = await send({ gameId: randomUUID(), startFen: START, moves: quietGame(4), player: 'white', resigned: false })
    expect(illegal.status).toBe(400)
    expect(unfinished.status).toBe(400)
    expect(await ctx.prisma.sparringGame.count()).toBe(0)
  })

  it('GET /api/sparring/opponent gives the place on the ladder, from the first win up', async () => {
    const opponent = async () => (await request(app.getHttpServer()).get('/api/sparring/opponent').set('Authorization', auth).expect(200)).body
    expect(await opponent()).toMatchObject({ level: 'l400', ladder: { rung: 0, key: 'first-win', level: 'l300', startFen: FIRST_WIN, winsToGo: 1, next: { key: 'pawns' } } })

    // The first win, sent by the browser: known by the server, paid, and it opens the next rung.
    const won = await send({ gameId: randomUUID(), startFen: FIRST_WIN, moves: FIRST_WIN_MATE, player: 'white', resigned: false, level: 'l300', hints: 0, undos: 0 })
    expect(won.body).toMatchObject({ counted: true, reason: null, countsForTrail: true, ladder: { from: 0, place: { rung: 1, key: 'pawns' } } })
    expect(await opponent()).toMatchObject({ ladder: { rung: 1, key: 'pawns', winsToGo: 2, next: { receives: ['n', 'n', 'b', 'b'] } } })
  })

  it('GET /api/sparring/opponent keeps who only played the listed opponents among them', async () => {
    const opponent = async () => (await request(app.getHttpServer()).get('/api/sparring/opponent').set('Authorization', auth).expect(200)).body
    const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'player@example.com' } })
    // 21 half-moves from the start: the last one, and so the mate, is White's.
    const won = (hints: number) => ({ userId: user.id, gameId: randomUUID(), startFen: START, moves: quietGame(21), player: 'white', level: 'l1000', ending: 'checkmate', studentMoves: 11, xpEarned: 0, hints, undos: 0, evalShown: false })
    await ctx.prisma.sparringGame.createMany({ data: [won(4)] })
    expect(await opponent()).toMatchObject({ level: 'l600', ladder: { key: 'l600', startFen: START, winsToGo: 2 } })
    await ctx.prisma.sparringGame.create({ data: won(0) })
    expect(await opponent()).toMatchObject({ level: 'l1000', ladder: { winsToGo: 1 } })
    await ctx.prisma.sparringGame.create({ data: won(0) })
    expect(await opponent()).toMatchObject({ level: 'l1200', ladder: { winsToGo: 2 } })
  })

  it('GET /api/sparring/opponent begins on the list for who knows how the pieces move', async () => {
    await ctx.prisma.user.update({ where: { email: 'player@example.com' }, data: { knowsMoves: 'library' } })
    const { body } = await request(app.getHttpServer()).get('/api/sparring/opponent').set('Authorization', auth).expect(200)
    expect(body).toMatchObject({ level: 'l600', ladder: { key: 'l600', startFen: START, winsToGo: 2 } })
  })

  it('ends the first win as a draw after 40 moves, and refuses the start a browser made up', async () => {
    const long = await send({ gameId: randomUUID(), startFen: FIRST_WIN, moves: quietGame(80, FIRST_WIN), player: 'white', resigned: false, level: 'l300' })
    expect(long.body).toMatchObject({ counted: true })
    expect(await ctx.prisma.sparringGame.findFirstOrThrow()).toMatchObject({ ending: 'draw', studentMoves: 40 })

    const madeUp = await send({ gameId: randomUUID(), startFen: '4k3/8/8/8/8/8/3PP3/R2QKB1R w KQ - 0 1', moves: ['a1a8'], player: 'white', resigned: true, level: 'l300' })
    expect(madeUp.body).toMatchObject({ counted: false })
  })

  it('a review of a game never sent → 404', async () => {
    const res = await request(app.getHttpServer()).post(`/api/sparring/games/${randomUUID()}/review`).set('Authorization', auth)
    expect(res.status).toBe(404)
  })

  it('GET /api/sparring/starts lists the end of the finished lessons, with the side studied', async () => {
    const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'player@example.com' } })
    const opening = await ctx.prisma.opening.create({
      data: {
        name: 'Caro-Kann',
        slug: 'caro-kann',
        styleTags: [],
        lessons: {
          create: [
            { title: 'Main line', order: 1, exercises: { create: { title: 'Practice', type: 'PRACTICE' } } },
            { title: 'Not studied', order: 2, exercises: { create: { title: 'Practice', type: 'PRACTICE' } } },
          ],
        },
      },
      include: { lessons: { include: { exercises: true }, orderBy: { order: 'asc' } } },
    })
    const exercise = opening.lessons[0].exercises[0]
    const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    const afterD4 = 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1'
    const afterC6 = 'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const e4 = await ctx.prisma.move.create({ data: { exerciseId: exercise.id, san: 'e4', fen: afterE4, isOpponentResponse: true } })
    await ctx.prisma.move.create({ data: { exerciseId: exercise.id, parentId: e4.id, san: 'c6', fen: afterC6 } })
    await ctx.prisma.userProgress.create({ data: { userId: user.id, exerciseId: exercise.id, nextReview: new Date() } })

    // A paid course whose third lesson is past the free sample: finished once, but locked now.
    const paid = await ctx.prisma.opening.create({
      data: {
        name: 'Paid Course',
        slug: 'paid-course',
        styleTags: [],
        accessMode: 'PAID',
        freeLessonCount: 0,
        lessons: { create: [{ title: 'Locked', order: 1, exercises: { create: { title: 'Practice', type: 'PRACTICE' } } }] },
      },
      include: { lessons: { include: { exercises: true } } },
    })
    const lockedExercise = paid.lessons[0].exercises[0]
    await ctx.prisma.move.create({ data: { exerciseId: lockedExercise.id, san: 'd4', fen: afterD4 } })
    await ctx.prisma.userProgress.create({ data: { userId: user.id, exerciseId: lockedExercise.id, nextReview: new Date() } })

    const res = await request(app.getHttpServer()).get('/api/sparring/starts').set('Authorization', auth)

    expect(res.status).toBe(200)
    expect(res.body).toEqual([
      { openingName: 'Caro-Kann', openingSlug: 'caro-kann', starts: [{ lessonId: opening.lessons[0].id, lessonTitle: 'Main line', order: 1, fen: afterC6, color: 'black' }] },
    ])

    // A position in the middle of a line pays too, even of a lesson not studied yet, whatever its move counters.
    const middle = await send({ gameId: randomUUID(), startFen: afterE4.replace(' 0 1', ' 3 9'), moves: quietGame(20, afterE4), player: 'black', resigned: true })
    expect(middle.body).toMatchObject({ counted: true })
    await ctx.prisma.sparringGame.deleteMany()
    // A game from that lesson's end pays; one from the locked lesson's end does not.
    const fromLesson = await send({ gameId: randomUUID(), startFen: afterC6, moves: quietGame(21, afterC6), player: 'black', resigned: true })
    const fromLocked = await send({ gameId: randomUUID(), startFen: afterD4, moves: quietGame(20, afterD4), player: 'black', resigned: true })
    expect(fromLesson.body).toMatchObject({ counted: true })
    // Paid, but from a set-up position: the trail counts only games from the start.
    expect(fromLesson.body.countsForTrail).toBe(false)
    expect(fromLocked.body).toMatchObject({ counted: false, reason: 'unknown-start' })
  })
})
