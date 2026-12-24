import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import {
  GameSourceUnavailableError,
  PlayerNotFoundError,
  type GameHistory,
  type GameHistoryQuery,
  type GameResult,
  type IGameHistorySource,
  type PlayedGame,
} from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { LichessGamesSource } from '../src/infrastructure/services/lichess-games.source'
import { ChessComGamesSource } from '../src/infrastructure/services/chesscom-games.source'

const SICILIAN = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Nf6']
const ITALIAN = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']

let n = 0
function game(family: string, color: 'white' | 'black', result: GameResult, moves: string[]): PlayedGame {
  n += 1
  return {
    id: `g${n}`,
    url: `https://lichess.org/g${n}`,
    playedAt: new Date(Date.UTC(2026, 10, 1 + (n % 28))).toISOString(),
    speed: 'blitz',
    playerColor: color,
    playerRating: 1600,
    opponentRating: 1600,
    result,
    opening: { family, name: family, eco: 'B50' },
    moves,
    evalCpAfterOpening: null,
  }
}
const times = (count: number, make: () => PlayedGame) => Array.from({ length: count }, make)

// Golden case: 18 Sicilians with Black, 2 wins (11% vs 50% expected), plus an Italian at par.
const GOLDEN = [
  ...times(2, () => game('Sicilian Defense', 'black', 'win', SICILIAN)),
  ...times(16, () => game('Sicilian Defense', 'black', 'loss', SICILIAN)),
  ...times(6, () => game('Italian Game', 'white', 'win', ITALIAN)),
  ...times(6, () => game('Italian Game', 'white', 'loss', ITALIAN)),
]

// 9 of 20 against equals: nothing beyond luck.
const AT_PAR = [
  ...times(9, () => game('French Defense', 'black', 'win', ['e4', 'e6', 'd4', 'd5'])),
  ...times(11, () => game('French Defense', 'black', 'loss', ['e4', 'e6', 'd4', 'd5'])),
]

const SLOW_120 = times(120, () => game('Italian Game', 'white', 'win', ITALIAN))

class FakeSource implements IGameHistorySource {
  calls: GameHistoryQuery[] = []
  constructor(private readonly behaviour: (query: GameHistoryQuery) => GameHistory) {}
  async recentGames(query: GameHistoryQuery): Promise<GameHistory> {
    this.calls.push(query)
    return this.behaviour(query)
  }
}

describe('DiagnosisController (e2e, fake game sources)', () => {
  let ctx: TestContext
  let app: INestApplication
  const lichess = new FakeSource((query) => {
    if (query.username === 'ninguem') throw new PlayerNotFoundError('lichess', query.username)
    // Golden partial case: 200 asked, Lichess slow, 120 arrived before the deadline.
    if (query.username === 'lento') return { games: SLOW_120, complete: false }
    if (query.username === 'empatado') return { games: AT_PAR, complete: true }
    return { games: GOLDEN, complete: true }
  })
  const chesscom = new FakeSource(() => {
    throw new GameSourceUnavailableError('chesscom', 'rate limited', 60)
  })

  beforeAll(async () => {
    ctx = await createTestApp((builder) =>
      builder.overrideProvider(LichessGamesSource).useValue(lichess).overrideProvider(ChessComGamesSource).useValue(chesscom),
    )
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    lichess.calls = []
  })
  afterAll(() => app.close())

  // A Black course whose lessons start 1.e4 c5 2.Nf3 d6: the app plays White's moves.
  async function seedSicilianCourse(): Promise<{ lessonId: string }> {
    const opening = await ctx.prisma.opening.create({
      data: { name: 'Defesa Siciliana — Equilibrado', slug: 'defesa-siciliana-equilibrado', family: 'defesa-siciliana', style: 'BALANCED', styleTags: [] },
    })
    const lesson = await ctx.prisma.lesson.create({ data: { title: 'Najdorf', order: 1, openingId: opening.id } })
    const exercise = await ctx.prisma.exercise.create({ data: {
        title: 'Najdorf',
        type: 'THEORY',
        lessonId: lesson.id,
        // As the importer saves it: the usual initial position, written out.
        initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      },
    })
    let parentId: string | null = null
    const line = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']
    for (const [i, san] of line.entries()) {
      const move: { id: string } = await ctx.prisma.move.create({
        data: { san, fen: 'x', exerciseId: exercise.id, parentId, isOpponentResponse: i % 2 === 0 },
      })
      parentId = move.id
    }
    return { lessonId: lesson.id }
  }

  it('GET /api/diagnosis points out the golden weakness and the course that covers it', async () => {
    const { lessonId } = await seedSicilianCourse()

    const res = await request(app.getHttpServer()).get('/api/diagnosis?platform=lichess&username=Aluno_1')

    expect(res.status).toBe(200)
    expect(lichess.calls[0]).toEqual({ username: 'Aluno_1', maxGames: 200, speeds: ['blitz', 'rapid', 'classical'] })
    expect(res.body.gamesAnalyzed).toBe(30)
    expect(res.body.partial).toBe(false)
    expect(res.body.weaknesses).toHaveLength(1)
    const [weak] = res.body.weaknesses
    expect(weak).toMatchObject({ family: 'Sicilian Defense', color: 'black', games: 18, verdict: 'below' })
    expect(weak.score).toBeCloseTo(2 / 18, 6)
    expect(weak.course).toMatchObject({
      slug: 'defesa-siciliana-equilibrado',
      family: 'defesa-siciliana',
      coveredGames: 18,
      deviation: { played: 'Nc6', courseMoves: ['Nf6'], games: 18, lesson: { id: lessonId } },
    })
    expect(res.body.lead).toMatchObject({ kind: 'weakness', opening: { family: 'Sicilian Defense' } })
    expect(res.body.nextStep).toEqual({
      course: {
        slug: 'defesa-siciliana-equilibrado',
        name: 'Defesa Siciliana — Equilibrado',
        family: 'defesa-siciliana',
        style: 'BALANCED',
        language: 'pt',
      },
      lesson: { id: lessonId, number: 1, title: 'Najdorf' },
      reason: { kind: 'deviation' },
    })
  })

  it('without a proven weakness, still opens with a fact and leads to a course', async () => {
    const { lessonId } = await seedSicilianCourse()
    const res = await request(app.getHttpServer()).get('/api/diagnosis?platform=lichess&username=empatado&language=es')

    expect(res.status).toBe(200)
    expect(res.body.weaknesses).toEqual([])
    expect(res.body.lead).toMatchObject({ kind: 'fact', opening: { family: 'French Defense', games: 20 } })
    expect(res.body.nextStep).toMatchObject({
      course: { language: 'pt' },
      lesson: { id: lessonId },
      reason: { kind: 'first-move', move: 'e4', color: 'black', games: 20, of: 20 },
    })
  })

  it('says there is no course when the catalog has none for the weakness', async () => {
    const res = await request(app.getHttpServer()).get('/api/diagnosis?platform=lichess&username=aluno')

    expect(res.status).toBe(200)
    expect(res.body.weaknesses[0].course).toBeNull()
  })

  it('passes the chosen number of games and speeds to the source', async () => {
    await request(app.getHttpServer()).get('/api/diagnosis?platform=lichess&username=aluno&maxGames=50&speeds=rapid,classical')

    expect(lichess.calls[0]).toMatchObject({ maxGames: 50, speeds: ['rapid', 'classical'] })
  })

  it('a slow platform yields a partial diagnosis with the games that arrived, not an error', async () => {
    const res = await request(app.getHttpServer()).get('/api/diagnosis?platform=lichess&username=lento')

    expect(res.status).toBe(200)
    expect(lichess.calls[0]).toMatchObject({ maxGames: 200 })
    expect(res.body).toMatchObject({ gamesAnalyzed: 120, partial: true })
  })

  it('404 when the player does not exist on the platform', async () => {
    const res = await request(app.getHttpServer()).get('/api/diagnosis?platform=lichess&username=ninguem')

    expect(res.status).toBe(404)
    // The web writes the sentence in the visitor's language; the API only names the case.
    expect(res.body).toMatchObject({ statusCode: 404, code: 'PLAYER_NOT_FOUND', message: 'Player not found.' })
  })

  it('503 when the platform is rate limiting, with the wait the platform asked for', async () => {
    const res = await request(app.getHttpServer()).get('/api/diagnosis?platform=chesscom&username=aluno')

    expect(res.status).toBe(503)
    expect(res.body).toMatchObject({ statusCode: 503, code: 'SOURCE_UNAVAILABLE', retryAfterSeconds: 60 })
    expect(res.body.message).toEqual(expect.any(String))
  })

  it.each([
    ['unknown platform', 'platform=fide&username=aluno'],
    ['username with spaces', 'platform=lichess&username=a%20b'],
    ['too many games', 'platform=lichess&username=aluno&maxGames=5000'],
    ['unknown language', 'platform=lichess&username=aluno&language=fr'],
    ['bullet is not an option', 'platform=lichess&username=aluno&speeds=bullet'],
  ])('400 for %s', async (_label, query) => {
    const res = await request(app.getHttpServer()).get(`/api/diagnosis?${query}`)

    expect(res.status).toBe(400)
  })

  it('400 for a bad username says so in English, for the web to translate', async () => {
    const res = await request(app.getHttpServer()).get('/api/diagnosis?platform=lichess&username=a%20b')

    expect(res.body.message).toEqual(['Invalid username.'])
  })
})
