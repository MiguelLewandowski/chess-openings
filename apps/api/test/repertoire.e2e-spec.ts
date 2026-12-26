import { randomUUID } from 'node:crypto'
import { Chess } from 'chess.js'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import {
  GameSourceUnavailableError,
  IngestStudy,
  PlayerNotFoundError,
  positionKey,
  type GameHistory,
  type GameHistoryQuery,
  type IGameHistorySource,
  type PlayedGame,
  type PositionTable,
  type RatingBand,
  type RepertoirePage,
} from '@chess-openings/domain'
import { storePositionTable } from '../src/infrastructure/position-table'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { ChessComGamesSource } from '../src/infrastructure/services/chesscom-games.source'
import { LichessGamesSource } from '../src/infrastructure/services/lichess-games.source'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const key = (line: string) => {
  const game = new Chess()
  for (const san of line.split(' ').filter(Boolean)) game.move(san)
  return positionKey(game.fen())
}
const position = (line: string, games: number, moves: Record<string, number>, band: RatingBand = 'FROM_1000') => ({
  key: key(line),
  band,
  games,
  cost: 0.2,
  moves: Object.entries(moves).map(([san, played]) => ({ san, games: played, next: key(`${line} ${san}`) })),
})
const answer = (line: string, san: string, loss: number, reply: string | null = null) => ({ key: key(line), san, loss, reply, facts: [] })

// What players of 1000 to 1400 do, rounded: against 1.e4 the page asks first, then against 1.d4.
const TABLE: PositionTable = {
  readAt: '2026-12-25T12:00:00.000Z',
  positions: [
    position('', 100_000, { e4: 66_000, d4: 22_000, a4: 300 }),
    position('e4', 66_000, { e5: 40_000, e6: 5_000, c5: 8_000, f6: 900 }),
    position('d4', 22_000, { d5: 12_000, Nf6: 4_000, e6: 1_800, e5: 900 }),
    position('e4 e6', 5_000, { d4: 3_000, Nf3: 1_500 }),
    position('d4 e6', 1_800, { e4: 700, c4: 500 }),
    position('d4 d5', 12_000, { c4: 4_000, Bf4: 3_000 }),
  ],
  answers: [
    answer('e4', 'e5', 0), answer('e4', 'e6', 0.2), answer('e4', 'c5', 0.05), answer('e4', 'f6', 0.9, 'd4'),
    answer('d4', 'd5', 0), answer('d4', 'Nf6', 0), answer('d4', 'e6', 0.15), answer('d4', 'e5', 1.1, 'dxe5'),
  ],
}

// Twelve games with Black, all 1.e4 e6: the French in most of them, 2.d4 c5 in a few.
const played = (moves: string, count: number, over: Partial<PlayedGame> = {}): PlayedGame[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `${moves}${i}`, url: 'https://lichess.org/x', playedAt: '2026-12-15T10:00:00.000Z', speed: 'blitz', playerColor: 'black', playerRating: 1430, opponentRating: 1430,
    result: 'loss', opening: { family: 'Teste', name: 'Teste', eco: null }, moves: moves.split(' '), evalCpAfterOpening: null, plyEvals: null, ...over,
  }))
const GAMES = [...played('e4 e6 d4 d5 Nc3', 8), ...played('e4 e6 d4 c5', 2), ...played('e4 e6 Nf3 d5', 2)]

class FakeSource implements IGameHistorySource {
  games = GAMES
  async recentGames({ username }: GameHistoryQuery): Promise<GameHistory> {
    if (username === 'ninguem') throw new PlayerNotFoundError('lichess', username)
    if (username === 'fila') throw new GameSourceUnavailableError('lichess', 'busy', 20)
    return { games: this.games, complete: true }
  }
}

const lesson = (title: string, moves: string) => `[Event "${title}"]\n[StudyName "French Defense"]\n[ChapterName "${title}"]\n[Orientation "black"]\n\n${moves} {Plan: ...c5.} *\n`

describe('My repertoire (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  const lichess = new FakeSource()
  const chesscom = new FakeSource()

  beforeAll(async () => {
    ctx = await createTestApp((builder) => builder.overrideProvider(LichessGamesSource).useValue(lichess).overrideProvider(ChessComGamesSource).useValue(chesscom))
    app = ctx.app
  })
  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    await storePositionTable(ctx.prisma, TABLE)
    lichess.games = chesscom.games = GAMES
  })
  afterAll(() => app.close())

  const http = () => app.getHttpServer()
  const as = (token?: string): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {})
  const guest = async () => {
    const { body } = await request(http()).post('/api/auth/guest').expect(201)
    return { id: body.user.id as string, token: body.token as string }
  }
  const page = async (token?: string, query = ''): Promise<RepertoirePage> => (await request(http()).get(`/api/repertoire?language=en${query}`).set(as(token)).expect(200)).body
  const keep = (token: string, line: string[], move: string, color = 'black') => request(http()).post('/api/repertoire/moves').set(as(token)).send({ color, line, move, source: 'SUGGESTED' })
  const next = async (token: string) => (await request(http()).get('/api/repertoire/next').set(as(token)).expect(200)).body
  const practise = (token: string, moveId: string, over = {}) =>
    request(http()).post(`/api/repertoire/moves/${moveId}/attempts`).set(as(token)).send({ attemptId: randomUUID(), mistakes: 0, pieceHints: 0, revealedMoves: 0, ...over })
  // As if the days had gone by, and the card had been on the board for a while when answered.
  const wait = (userId: string, days: number) => ctx.prisma.$executeRaw`
    UPDATE "RepertoireMove" SET "nextReview" = "nextReview" - ${days} * interval '1 day', "servedAt" = "servedAt" - interval '1 minute' WHERE "userId" = ${userId}`

  async function french(options: { accessMode?: 'PAID' } = {}) {
    await new IngestStudy(new PgnParserService(), { getEvaluationsBatch: async () => ({}) }, { generateExplanationsBatch: async () => ({}) }, app.get(PrismaContentRepository)).execute(
      [lesson('The main idea', '1. e4 e6 2. d4 d5 3. e5'), lesson('Against 2.Nf3', '1. e4 e6 2. Nf3 d5 3. exd5 exd5')].join('\n'),
      { useAuthorComments: true, language: 'en' },
    )
    if (options.accessMode) await ctx.prisma.opening.updateMany({ data: { accessMode: options.accessMode, freeLessonCount: 0 } })
    return ctx.prisma.exercise.findMany({ where: { type: 'PRACTICE', cardKind: null }, orderBy: { lesson: { order: 'asc' } } })
  }
  const study = (token: string, exerciseId: string) =>
    request(http()).post(`/api/progress/${exerciseId}`).set(as(token)).send({ mistakes: 0, pieceHints: 0, revealedMoves: 0, attemptId: randomUUID() }).expect(201)

  it('shows a visitor the first hole with answers to it, and asks for no account', async () => {
    const body = await page()
    expect(body).toMatchObject({ band: 'FROM_1000', bandSource: null, side: 'black', chosenToday: 0, readAt: TABLE.readAt })
    expect(body.black).toMatchObject({ started: false, ready: [1, 0, 0, 0, 0], gap: { line: ['e4'], moveNumber: 1, reach: 0.66, essential: true, volume: 'enough' } })
    expect(body.black.gap?.answers.map((a) => a.san)).toEqual(['e5', 'c5', 'e6'])
    // Not offered, but known: the page can say what it costs to who plays it on the board.
    expect(body.black.gap?.checked).toContainEqual({ san: 'f6', loss: 0.9, reply: 'd4' })
    expect(body.white.gap).toMatchObject({ line: [], moveNumber: 1, reach: 1 })
  })

  it('takes the answer, and moves on to the next hole', async () => {
    const { token } = await guest()
    const { body } = await keep(token, ['e4'], 'e6').expect(200)
    expect(body.san).toBe('e6')
    // Tomorrow in Brasília, at any hour of today.
    expect(new Date(body.nextReview).getTime() - Date.now()).toBeGreaterThan(0)

    const after = await page(token)
    expect(after).toMatchObject({ side: 'black', chosenToday: 1, black: { started: true } })
    expect(after.black.ready[1]).toBeCloseTo(0.66, 5)
    // 0.66 of the games x 0.6: more often than 1.d4.
    expect(after.black.gap).toMatchObject({ line: ['e4', 'e6', 'd4'], moveNumber: 2 })
  })

  it('says what an answer has to do with what the student already plays', async () => {
    const { token } = await guest()
    await keep(token, ['e4'], 'e6').expect(200)
    for (const [line, move] of [['e4 e6 d4', 'd5'], ['e4 e6 Nf3', 'd5']]) await keep(token, line.split(' '), move).expect(200)

    const { gap } = (await page(token)).black
    expect(gap?.line).toEqual(['d4'])
    // 1.d4 e6 2.e4 is the same position as 1.e4 e6 2.d4.
    expect(gap?.answers[0]).toMatchObject({ san: 'e6', setup: { courseName: null }, joins: { san: 'e4', courseName: null } })
    expect(gap?.answers.slice(1).map((a) => a.joins)).toEqual([null, null])
  })

  it('keeps one card when the same move is chosen twice, even at once', async () => {
    const { id, token } = await guest()
    const sent = await Promise.all([keep(token, ['d4'], 'd5'), keep(token, ['d4'], 'd5')])
    expect(sent.map((r) => r.status)).toEqual([200, 200])
    await ctx.prisma.repertoireMove.updateMany({ data: { interval: 6, repetitions: 2 } })
    await keep(token, ['d4'], 'd5').expect(200)
    expect(await ctx.prisma.repertoireMove.findMany({ where: { userId: id } })).toMatchObject([{ san: 'd5', line: 'd4', interval: 6, repetitions: 2 }])

    // Another move takes its place, from the start.
    await keep(token, ['d4'], 'Nf6').expect(200)
    expect(await ctx.prisma.repertoireMove.findMany({ where: { userId: id } })).toMatchObject([{ san: 'Nf6', interval: 0, repetitions: 0 }])
  })

  it('refuses what is not a game, the wrong side and who has no account', async () => {
    const { token } = await guest()
    await keep(token, ['d5'], 'e4').expect(400)
    await keep(token, ['d4'], 'Ke5').expect(400)
    await keep(token, ['d4'], 'd5', 'white').expect(400)
    await keep('nobody', ['d4'], 'd5').expect(401)
  })

  it('remembers the band the student chose, and shows another one without changing it', async () => {
    const { token } = await guest()
    await request(http()).patch('/api/repertoire/band').set(as(token)).send({ band: 'FROM_1800' }).expect(200)
    expect(await page(token)).toMatchObject({ band: 'FROM_1800', bandSource: 'CHOSEN' })
    expect((await page(token, '&band=UP_TO_1000')).band).toBe('UP_TO_1000')
    expect((await page(token)).band).toBe('FROM_1800')
    await request(http()).get('/api/repertoire?language=en&band=2000').expect(400)
  })

  describe('with a course', () => {
    it('counts the course the student studies as answers, without copying anything', async () => {
      const [main] = await french()
      const { id, token } = await guest()
      await study(token, main.id)

      const { side, black } = await page(token)
      expect(side).toBe('black')
      expect(black.ready.slice(0, 3).map((part) => Number(part.toFixed(3)))).toEqual([1, 0.66, 0.594])
      expect(black.gap?.line).toEqual(['d4'])
      expect(black.gap?.answers[0]).toMatchObject({ san: 'e6', setup: { courseName: 'French Defense' }, joins: { san: 'e4', courseName: 'French Defense' } })
      expect(await ctx.prisma.repertoireMove.count({ where: { userId: id } })).toBe(0)
    })

    it('points at the lesson that teaches an answer, and never only at one that is locked', async () => {
      await french()
      const open = (await page()).black.gap?.answers
      expect(open?.[0]).toMatchObject({ san: 'e6', taughtBy: { title: 'The main idea', courseName: 'French Defense', locked: false } })

      await ctx.prisma.opening.updateMany({ data: { accessMode: 'PAID', freeLessonCount: 0 } })
      const locked = (await page()).black.gap?.answers
      expect(locked?.map((a) => [a.san, a.taughtBy?.locked ?? null])).toEqual([['e6', true], ['e5', null], ['c5', null]])

      // A lesson in Portuguese is no use to who reads in English, and a draft does not exist.
      await ctx.prisma.opening.updateMany({ data: { accessMode: 'FREE', language: 'pt' } })
      expect((await page()).black.gap?.answers.every((a) => a.taughtBy === null)).toBe(true)
      await ctx.prisma.opening.updateMany({ data: { language: 'en', status: 'DRAFT' } })
      expect((await page()).black.gap?.answers.every((a) => a.taughtBy === null)).toBe(true)
    })

    it('never asks for a move the course came to teach', async () => {
      const [main] = await french()
      const { id, token } = await guest()
      await keep(token, ['e4'], 'e6').expect(200)
      await keep(token, ['d4'], 'd5').expect(200)
      await wait(id, 2)
      expect((await next(token)).dueLeft).toBe(1)

      await study(token, main.id)
      const { card, dueLeft } = await next(token)
      expect([card.line, card.san, dueLeft]).toEqual([['d4'], 'd5', 0])
      // Put away, not deleted.
      expect(await ctx.prisma.repertoireMove.count({ where: { userId: id } })).toBe(2)
    })
  })

  describe('practice', () => {
    it('asks for the move from tomorrow on, with the way to it, and spaces it out', async () => {
      const { id, token } = await guest()
      await keep(token, ['d4'], 'd5').expect(200)
      expect(await next(token)).toEqual({ card: null, dueLeft: 0 })

      await wait(id, 2)
      const { card } = await next(token)
      expect(card).toMatchObject({ color: 'black', line: ['d4'], san: 'd5' })
      await practise(token, card.id).expect(400) // too fast
      await wait(id, 0)
      const { body } = await practise(token, card.id).expect(200)
      expect(body).toMatchObject({ result: 'solved', intervalDays: 1, streak: 1 })
      expect(body.xpEarned).toBeGreaterThan(0)
      expect(await ctx.prisma.user.findUnique({ where: { id } })).toMatchObject({ xp: body.xpEarned, streak: 1 })
      expect((await next(token)).card).toBeNull()
    })

    it('counts an answer sent twice once, and only from its owner', async () => {
      const { id, token } = await guest()
      const { body: kept } = await keep(token, ['d4'], 'd5').expect(200)
      await wait(id, 2)
      await next(token)
      await wait(id, 0)
      const attemptId = randomUUID()
      const sent = await Promise.all([practise(token, kept.id, { attemptId }), practise(token, kept.id, { attemptId })])
      expect(sent.map((r) => [r.status, r.body.xpEarned])).toEqual([[200, sent[0].body.xpEarned], [200, sent[0].body.xpEarned]])
      expect(await ctx.prisma.repertoireAttempt.count()).toBe(1)
      await practise((await guest()).token, kept.id).expect(404)
    })
  })

  it('is closed until the games are imported', async () => {
    const { token } = await guest()
    const shell = async () => (await request(http()).get('/api/progress/today').set(as(token)).expect(200)).body
    expect(await shell()).toMatchObject({ repertoireOpen: true })
    await ctx.prisma.positionFrequency.deleteMany()
    expect(await shell()).toMatchObject({ repertoireOpen: false })
  })

  it('is part of the day: the menu counts it, and today says how much comes back tomorrow', async () => {
    const { id, token } = await guest()
    const day = async () => (await request(http()).get('/api/progress/day').set(as(token)).expect(200)).body
    const shell = async () => (await request(http()).get('/api/progress/today').set(as(token)).expect(200)).body
    const { body: kept } = await keep(token, ['d4'], 'd5').expect(200)
    expect(await day()).toEqual({ walks: [], backTomorrow: 1, ownMoves: { due: 0, next: kept.nextReview } })
    expect(await shell()).toMatchObject({ due: 0, ownMovesDue: 0 })

    await wait(id, 2)
    expect(await day()).toEqual({ walks: [], backTomorrow: 0, ownMoves: { due: 1, next: null } })
    expect(await shell()).toMatchObject({ due: 0, ownMovesDue: 1 })
  })

  it('stops asking for a move behind one the student gave up', async () => {
    const { id, token } = await guest()
    await keep(token, ['d4'], 'd5').expect(200)
    await keep(token, ['d4', 'd5', 'c4'], 'e6').expect(200)
    await wait(id, 2)
    expect((await next(token)).dueLeft).toBe(1)

    await keep(token, ['d4'], 'Nf6').expect(200)
    await wait(id, 2)
    expect(await next(token)).toMatchObject({ card: { san: 'Nf6' }, dueLeft: 0 })
  })

  describe('from the games already played', () => {
    const games = (query: string, token?: string) => request(http()).get(`/api/repertoire/games?${query}`).set(as(token))
    const climb = async (token: string, from: RatingBand) => (await request(http()).get(`/api/repertoire/climb?from=${from}`).set(as(token)).expect(200)).body

    it('proposes the rating and the moves that repeat, and keeps nothing', async () => {
      const { body } = await games('platform=lichess&username=alguem').expect(200)

      expect(body).toMatchObject({ games: 12, partial: false, rating: { speed: 'blitz', rating: 1430, games: 12, lichess: 1430, band: 'FROM_1400' } })
      expect(body.moves).toEqual([
        { color: 'black', line: ['e4'], san: 'e6', times: 12, met: 12, checked: [{ san: 'e6', loss: 0.2, reply: null }] },
        { color: 'black', line: ['e4', 'e6', 'd4'], san: 'd5', times: 8, met: 10, checked: [] },
      ])
      expect(await ctx.prisma.repertoireMove.count()).toBe(0)
    })

    it('leaves out what the student already answers, and only leaves their band well past its limit', async () => {
      const { token } = await guest()
      await request(http()).patch('/api/repertoire/band').set(as(token)).send({ band: 'FROM_1000' }).expect(200)
      await keep(token, ['e4'], 'e6').expect(200)

      const { body } = await games('platform=lichess&username=alguem', token).expect(200)

      expect(body.rating.band).toBe('FROM_1000')
      expect(body.moves.map(({ san }: { san: string }) => san)).toEqual(['d5'])
    })

    it('converts the rating of Chess.com, and says nothing with too few games', async () => {
      chesscom.games = played('e4 e6', 12, { playerRating: 900 })
      expect((await games('platform=chesscom&username=alguem').expect(200)).body.rating).toMatchObject({ rating: 900, lichess: 1360, band: 'FROM_1000' })

      chesscom.games = played('e4 e6', 4)
      expect((await games('platform=chesscom&username=alguem').expect(200)).body).toMatchObject({ games: 4, rating: null })
    })

    it('says why the games did not come', async () => {
      await games('platform=lichess&username=ninguem').expect(404)
      await games('platform=lichess&username=fila').expect(503)
      await games('platform=lichess&username=x').expect(400)
    })

    it('does not count them as the new answers of the day', async () => {
      const { token } = await guest()
      await request(http()).post('/api/repertoire/moves').set(as(token)).send({ color: 'black', line: ['e4'], move: 'e6', source: 'GAMES' }).expect(200)
      expect((await page(token)).chosenToday).toBe(0)
    })

    it('shows what became common after moving up, against every band', async () => {
      const { token } = await guest()
      await storePositionTable(ctx.prisma, {
        ...TABLE,
        positions: [
          ...TABLE.positions,
          position('', 100_000, { e4: 60_000, d4: 30_000, c4: 1_000, Nf3: 5_000 }, 'FROM_1400'),
          position('e4', 60_000, { e5: 30_000, e6: 9_000 }, 'FROM_1400'),
          position('c4', 1_000, { e5: 500 }, 'FROM_1400'),
          position('Nf3', 5_000, { d5: 2_000 }, 'FROM_1400'),
        ],
      })
      await request(http()).patch('/api/repertoire/band').set(as(token)).send({ band: 'FROM_1400', source: 'GAMES' }).expect(200)

      const { from, band, became } = await climb(token, 'FROM_1000')

      expect({ from, band }).toEqual({ from: 'FROM_1000', band: 'FROM_1400' })
      expect(became).toEqual([{ color: 'black', line: ['Nf3'], reach: { UP_TO_1000: 0, FROM_1000: 0, FROM_1400: 0.05, FROM_1800: 0 } }])
      expect((await climb(token, 'FROM_1800')).became).toEqual([])

      const at = async (line: string) => (await request(http()).get('/api/repertoire').query({ language: 'pt', at: line }).set(as(token)).expect(200)).body as RepertoirePage
      expect((await page(token)).black.gap?.line).toEqual(['e4'])
      expect((await at('Nf3')).black.gap?.line).toEqual(['Nf3'])
      expect((await at('Nf3 Ke4')).black.gap?.line).toEqual(['e4'])
    })
  })

  it('goes with the account when it is deleted', async () => {
    const { id, token } = await guest()
    await keep(token, ['d4'], 'd5').expect(200)
    await ctx.prisma.user.delete({ where: { id } })
    expect(await ctx.prisma.repertoireMove.count()).toBe(0)
  })
})
