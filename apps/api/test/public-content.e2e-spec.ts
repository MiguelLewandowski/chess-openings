import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import {
  PlayerNotFoundError,
  type GameHistory,
  type GameHistoryQuery,
  type IGameHistorySource,
  type PlayedGame,
} from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { LichessGamesSource } from '../src/infrastructure/services/lichess-games.source'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const COURSE = 'defesa-siciliana'
const OPEN_COMMENT = 'COMENTARIO-ABERTO'
const LOCKED_COMMENT = 'COMENTARIO-TRANCADO'

// The free lesson follows the main line; only the locked one teaches 5...a6.
const OPEN_LINE = ['e4', 'c5', 'Nf3', 'd6']
const LOCKED_LINE = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']

// A visitor whose games follow the paid course up to the move only a locked lesson teaches.
const probingGame = (i: number): PlayedGame => ({
  id: `g${i}`,
  url: `https://lichess.org/g${i}`,
  playedAt: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
  speed: 'blitz',
  playerColor: 'black',
  playerRating: 1600,
  opponentRating: 1600,
  result: 'loss',
  opening: { family: 'Sicilian Defense', name: 'Sicilian Defense', eco: 'B50' },
  moves: [...LOCKED_LINE.slice(0, -1), 'g6'],
  evalCpAfterOpening: null,
})

class FakeSource implements IGameHistorySource {
  async recentGames({ username }: GameHistoryQuery): Promise<GameHistory> {
    if (username !== 'curioso') throw new PlayerNotFoundError('lichess', username)
    return { games: Array.from({ length: 16 }, (_, i) => probingGame(i)), complete: true }
  }
}

// What GET /lessons/:id refuses must not leave through any other door.
describe('Lesson content without an account (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let ids: { lessons: string[]; exercises: string[]; moves: string[] }

  beforeAll(async () => {
    ctx = await createTestApp((builder) => builder.overrideProvider(LichessGamesSource).useValue(new FakeSource()))
    app = ctx.app
    await resetDatabase(ctx.prisma)
    ids = await seedPaidCourse()
  })

  afterAll(() => app.close())

  const http = () => app.getHttpServer()

  async function seedPaidCourse() {
    const opening = await ctx.prisma.opening.create({
      data: { name: 'Defesa Siciliana', slug: COURSE, styleTags: [], accessMode: 'PAID', freeLessonCount: 1 },
    })
    const seeded = { lessons: [] as string[], exercises: [] as string[], moves: [] as string[] }
    for (const [i, line] of [OPEN_LINE, LOCKED_LINE].entries()) {
      const lesson = await ctx.prisma.lesson.create({ data: { title: `Lição ${i + 1}`, order: i + 1, openingId: opening.id } })
      const exercise = await ctx.prisma.exercise.create({
        data: { title: 'Teoria', type: 'THEORY', lessonId: lesson.id, initialFen: START_FEN },
      })
      seeded.lessons.push(lesson.id)
      seeded.exercises.push(exercise.id)
      let parentId: string | null = null
      for (const [ply, san] of line.entries()) {
        const move: { id: string } = await ctx.prisma.move.create({
          data: {
            san,
            fen: `fen-${i}-${ply}`,
            exerciseId: exercise.id,
            parentId,
            isOpponentResponse: ply % 2 === 0,
            coachInsights: { comment: i === 0 ? OPEN_COMMENT : `${LOCKED_COMMENT} Plan: ...a6` },
          },
        })
        seeded.moves.push(move.id)
        parentId = move.id
      }
    }
    return seeded
  }

  // Every GET the app registers, so a route added later is checked without touching this file.
  function getRoutes(): string[] {
    interface Layer { route?: { path: string; methods: Record<string, boolean> } }
    const express = app.getHttpAdapter().getInstance() as { _router: { stack: Layer[] } }
    return express._router.stack.flatMap(({ route }) => (route?.methods.get ? [route.path] : []))
  }

  it('the route that gave the next move of any position is gone (404)', async () => {
    const res = await request(http()).get('/api/moves/expected').query({ fen: 'fen-1-3' })
    expect(res.status).toBe(404)
  })

  it('no GET route answers a visitor with a lesson comment, whatever id or position they try', async () => {
    const routes = getRoutes()
    expect(routes).toEqual(expect.arrayContaining(['/api/openings', '/api/openings/covers', '/api/lessons/:id']))

    const candidates = [COURSE, ...ids.lessons, ...ids.exercises, ids.moves[0], ids.moves[ids.moves.length - 1]]
    const query = { fen: 'fen-1-3', platform: 'lichess', username: 'curioso' }
    for (const route of routes) {
      const paths = route.includes(':') ? candidates.map((id) => route.replace(/:\w+/g, id)) : [route]
      for (const path of paths) {
        const { text } = await request(http()).get(path).query(query)
        expect({ path, leaks: /COMENTARIO-|coachInsights/.test(text ?? '') }).toEqual({ path, leaks: false })
      }
    }
  })

  it('the covers draw only the free lesson of a paid course', async () => {
    const res = await request(http()).get('/api/openings/covers').expect(200)
    expect(res.body[0].moves.map((m: { san: string }) => m.san)).toEqual(OPEN_LINE)
  })

  it('the diagnosis recommends the paid course without telling the move of a locked lesson', async () => {
    const res = await request(http()).get('/api/diagnosis').query({ platform: 'lichess', username: 'curioso' }).expect(200)
    const [weak] = res.body.weaknesses
    expect(weak.course).toMatchObject({ slug: COURSE, coveredGames: 16, deviation: null })
    // As a word: the random ids of the body may well have an "a6" inside.
    expect(JSON.stringify(res.body)).not.toMatch(/\ba6\b/)
  })
})
