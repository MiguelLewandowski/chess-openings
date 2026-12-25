import request from 'supertest'
import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import {
  PUZZLE_DAILY_XP_CAP,
  PUZZLE_SOLVED_XP,
  GameSourceUnavailableError,
  PlayerNotFoundError,
  type GameHistory,
  type GameHistoryQuery,
  type IGameHistorySource,
  type PlayedGame,
} from '@chess-openings/domain'
import { LichessGamesSource } from '../src/infrastructure/services/lichess-games.source'
import { ChessComGamesSource } from '../src/infrastructure/services/chesscom-games.source'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const CLEAN = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }

// Golden game: 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6 4.Qf3?? — White had 4.Qxf7# (ply 6 is White's 4th move).
const GAME: PlayedGame = {
  id: 'golden1',
  url: 'https://lichess.org/golden1',
  playedAt: '2026-12-15T10:00:00.000Z',
  speed: 'blitz',
  playerColor: 'white',
  playerRating: 850,
  opponentRating: 870,
  result: 'loss',
  opening: { family: 'Bishop\'s Opening', name: 'Bishop\'s Opening', eco: 'C23' },
  moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qf3', 'd6'],
  evalCpAfterOpening: null,
  plyEvals: null,
}
const BEFORE_QF3 = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'
const MISSED_MATE = { gameId: 'golden1', ply: 6, bestMove: 'h5f7', kind: 'missed-mate', piece: null }

class FakeSource implements IGameHistorySource {
  calls: GameHistoryQuery[] = []
  async recentGames(query: GameHistoryQuery): Promise<GameHistory> {
    this.calls.push(query)
    if (query.username === 'ninguem') throw new PlayerNotFoundError('lichess', query.username)
    if (query.username === 'fila') throw new GameSourceUnavailableError('lichess', 'busy', 20)
    return { games: [GAME], complete: true }
  }
}

describe('MistakesController (e2e, fake game source)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string
  const lichess = new FakeSource()
  const auth = () => `Bearer ${token}`
  const http = () => request(app.getHttpServer())

  beforeAll(async () => {
    ctx = await createTestApp((builder) => builder.overrideProvider(LichessGamesSource).useValue(lichess).overrideProvider(ChessComGamesSource).useValue(new FakeSource()))
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    lichess.calls = []
    const register = await http().post('/api/auth/register').send({ email: 'student@example.com', password: 'securepass123', name: 'Student' })
    token = register.body.token
  })

  afterAll(() => app.close())

  const save = (found: object[]) => http().post('/api/mistakes').set('Authorization', auth()).send({ platform: 'lichess', username: 'someone', found })

  it('needs a session', async () => {
    expect((await http().get('/api/mistakes/overview')).status).toBe(401)
  })

  it('hands over whole recent games without storing anything', async () => {
    const res = await http().get('/api/mistakes/games?platform=lichess&username=someone').set('Authorization', auth())
    expect(res.status).toBe(200)
    expect(res.body.games[0]).toMatchObject({ id: 'golden1', playerColor: 'white', moves: GAME.moves, evals: null })
    expect(lichess.calls[0]).toMatchObject({ wholeGames: true, maxGames: 20 })
    expect(await ctx.prisma.gameMistake.count()).toBe(0)

    expect((await http().get('/api/mistakes/games?platform=lichess&username=ninguem').set('Authorization', auth())).status).toBe(404)
    expect((await http().get('/api/mistakes/games?platform=lichess&username=a b').set('Authorization', auth())).status).toBe(400)
    // The platform's queue is full: 503 with when to come back, which the page shows.
    const busy = await http().get('/api/mistakes/games?platform=lichess&username=fila').set('Authorization', auth())
    expect(busy.status).toBe(503)
    expect(busy.body).toMatchObject({ code: 'SOURCE_UNAVAILABLE', retryAfterSeconds: 20 })
    // The request carries a way to tell the source the student left.
    expect(typeof lichess.calls[0].gaveUp).toBe('function')
  })

  it('keeps the position the server replayed, refuses what the game does not back, and never doubles a card', async () => {
    const first = await save([MISSED_MATE, { ...MISSED_MATE, ply: 5 }, { ...MISSED_MATE, gameId: 'made-up' }, { ...MISSED_MATE, ply: 4, bestMove: 'h5h4' }])
    expect(first.status).toBe(200)
    // ply 5 is the opponent's; the made-up game is not the player's; ply 4's "better move" is the one played.
    expect(first.body).toEqual({ saved: 1, inRepertoire: 0, rejected: 3, refused: { gameGone: 1, notConfirmed: 2, overLimit: 0 } })

    const stored = await ctx.prisma.gameMistake.findFirstOrThrow()
    expect(stored).toMatchObject({ fen: BEFORE_QF3, playedSan: 'Qf3', bestSan: 'Qxf7#', gameUrl: 'https://lichess.org/golden1', kind: 'missed-mate' })

    expect((await save([MISSED_MATE])).body).toMatchObject({ saved: 0, rejected: 0 })
    expect(await ctx.prisma.gameMistake.count()).toBe(1)
    // A kind the board rules do not know is refused before it reaches the domain.
    expect((await save([{ ...MISSED_MATE, kind: 'blunder' }])).status).toBe(400)
  })

  it('brings the answer of the repertoire back sooner instead of making a card', async () => {
    // 4.Qxf7# is the student's answer there, chosen before the game and not due for a month.
    const keep = await http().post('/api/repertoire/moves').set('Authorization', auth()).send({ color: 'white', line: GAME.moves.slice(0, 6), move: 'Qxf7#', source: 'OWN' })
    expect(keep.status).toBe(200)
    const nextReview = new Date(Date.now() + 30 * 86_400_000)
    await ctx.prisma.repertoireMove.updateMany({ data: { chosenAt: new Date('2026-12-01T12:00:00Z'), nextReview } })

    expect((await save([MISSED_MATE])).body).toEqual({ saved: 0, inRepertoire: 1, rejected: 0, refused: { gameGone: 0, notConfirmed: 0, overLimit: 0 } })
    expect(await ctx.prisma.gameMistake.count()).toBe(0)
    const card = await ctx.prisma.repertoireMove.findFirstOrThrow()
    expect(card.nextReview.getTime()).toBeLessThan(Date.now() + 2 * 86_400_000)

    // Practised since: the same game says nothing new.
    await ctx.prisma.repertoireMove.updateMany({ data: { chosenAt: new Date(), nextReview } })
    await save([MISSED_MATE])
    expect((await ctx.prisma.repertoireMove.findFirstOrThrow()).nextReview).toEqual(nextReview)
  })

  it('counts the cards by kind, serves the due one, pays once and brings it back by SM-2', async () => {
    await save([MISSED_MATE])
    const overview = await http().get('/api/mistakes/overview').set('Authorization', auth())
    expect(overview.body).toEqual({ total: 1, due: 1, byKind: [{ kind: 'missed-mate', count: 1 }] })

    const next = await http().get('/api/mistakes/next').set('Authorization', auth())
    expect(next.body).toMatchObject({ dueLeft: 0, card: { fen: BEFORE_QF3, bestMove: 'h5f7', playedSan: 'Qf3', playerColor: 'white', moveNumber: 4, platform: 'lichess' } })
    const id = next.body.card.id as string
    const answer = (attemptId: string) => http().post(`/api/mistakes/${id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId })

    // Straight after it was served: too fast for a person.
    expect((await answer(randomUUID())).status).toBe(400)

    await ctx.prisma.gameMistake.update({ where: { id }, data: { servedAt: new Date(Date.now() - 10_000) } })
    const attemptId = randomUUID()
    const solved = await answer(attemptId)
    expect(solved.status).toBe(200)
    expect(solved.body).toMatchObject({ result: 'solved', xpEarned: PUZZLE_SOLVED_XP, intervalDays: 1 })
    // A resend returns the first answer without paying again.
    expect((await answer(attemptId)).body).toMatchObject({ xpEarned: PUZZLE_SOLVED_XP })
    expect(await ctx.prisma.user.findFirstOrThrow({ select: { xp: true } })).toEqual({ xp: PUZZLE_SOLVED_XP })

    // Answered: no longer due today, and a second answer needs a new serve.
    expect((await http().get('/api/mistakes/next').set('Authorization', auth())).body).toEqual({ card: null, dueLeft: 0 })
    expect((await answer(randomUUID())).status).toBe(400)
  })

  it('shares the puzzles\' daily XP cap', async () => {
    await save([MISSED_MATE])
    const user = await ctx.prisma.user.findFirstOrThrow({ select: { id: true } })
    const puzzle = await ctx.prisma.puzzle.create({ data: { lichessId: 'x', fen: BEFORE_QF3, moves: 'h5f7', rating: 600, band: 12, themes: [], openingTags: [] } })
    await ctx.prisma.puzzleAttempt.create({
      data: { userId: user.id, attemptId: 'a', puzzleId: puzzle.id, result: 'solved', rated: true, ratingBefore: 800, ratingAfter: 810, xpEarned: PUZZLE_DAILY_XP_CAP, source: 'adaptive' },
    })
    const next = await http().get('/api/mistakes/next').set('Authorization', auth())
    await ctx.prisma.gameMistake.update({ where: { id: next.body.card.id }, data: { servedAt: new Date(Date.now() - 10_000) } })
    const res = await http().post(`/api/mistakes/${next.body.card.id}/attempts`).set('Authorization', auth()).send({ ...CLEAN, attemptId: randomUUID() })
    expect(res.body).toMatchObject({ result: 'solved', xpEarned: 0, dailyCapReached: true })
  })

  it('does not answer for another student\'s card', async () => {
    await save([MISSED_MATE])
    const card = await ctx.prisma.gameMistake.findFirstOrThrow()
    const other = await http().post('/api/auth/register').send({ email: 'other@example.com', password: 'securepass123', name: 'Other' })
    const res = await http().post(`/api/mistakes/${card.id}/attempts`).set('Authorization', `Bearer ${other.body.token}`).send({ ...CLEAN, attemptId: randomUUID() })
    expect(res.status).toBe(404)
  })
})
