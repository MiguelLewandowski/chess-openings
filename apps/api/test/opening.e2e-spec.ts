import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { join } from 'node:path'
import { loadCourseSheet, sheetPath, sheetSlugs, writeCourseSheet } from '../src/infrastructure/course-sheets'
import type { PrismaService } from '../src/infrastructure/prisma.service'

describe('the sheets of the house courses (content/fichas)', () => {
  const dir = join(__dirname, '../../../content/fichas')

  it.each(sheetSlugs(dir))('%s is complete and its cover can be played', (slug) => {
    expect(loadCourseSheet(sheetPath(slug, dir)).outcomes).toHaveLength(3)
  })

  it('refuses a course without a sheet', () => {
    expect(() => loadCourseSheet(sheetPath('curso-sem-ficha', dir))).toThrow('o curso não tem ficha')
  })
})

describe('OpeningController (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(() => resetDatabase(ctx.prisma))
  afterAll(() => app.close())

  it('GET /api/openings → 200 + array', async () => {
    await ctx.prisma.opening.create({
      data: { name: 'Italian Game', slug: 'italian-game', styleTags: ['open'] },
    })

    const res = await request(app.getHttpServer()).get('/api/openings')

    expect(res.status).toBe(200)
    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body).toHaveLength(1)
    expect(res.body[0]).toMatchObject({ slug: 'italian-game' })
  })

  it('GET /api/openings/:slug with invalid slug → 404', async () => {
    const res = await request(app.getHttpServer()).get('/api/openings/does-not-exist')
    expect(res.status).toBe(404)
  })

  describe('GET /api/openings/covers', () => {
    const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const AFTER_C5 = 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'

    // An opening whose first lesson's theory is 1.e4 e5, with 1...c5 as a sideline.
    async function openingWithLine(slug: string, data: { accessMode?: 'FREE' | 'PAID'; freeLessonCount?: number } = {}) {
      const opening = await ctx.prisma.opening.create({ data: { name: slug, slug, styleTags: [], ...data } })
      const lesson = await ctx.prisma.lesson.create({ data: { title: 'Lesson 1', order: 1, branch: '1...e5', openingId: opening.id } })
      // A later lesson must not be the one that gives the cover.
      await ctx.prisma.lesson.create({ data: { title: 'Lesson 2', order: 2, openingId: opening.id } })
      const theory = await ctx.prisma.exercise.create({ data: { title: 'Theory', type: 'THEORY', initialFen: START, lessonId: lesson.id } })
      const e4 = await ctx.prisma.move.create({ data: { san: 'e4', fen: AFTER_E4, exerciseId: theory.id } })
      await ctx.prisma.move.create({ data: { san: 'e5', fen: AFTER_E5, isOpponentResponse: true, parentId: e4.id, exerciseId: theory.id } })
      await ctx.prisma.move.create({ data: { san: 'c5', fen: AFTER_C5, isOpponentResponse: true, parentId: e4.id, exerciseId: theory.id } })
      return opening
    }

    it('without a token, gives the main line of each course first lesson', async () => {
      const opening = await openingWithLine('kings-pawn')

      const res = await request(app.getHttpServer()).get('/api/openings/covers')

      expect(res.status).toBe(200)
      expect(res.body).toEqual([
        {
          openingId: opening.id,
          initialFen: START,
          chosen: false,
          branch: '1...e5',
          moves: [
            expect.objectContaining({ san: 'e4', fen: AFTER_E4, parentId: null, isOpponentResponse: false }),
            expect.objectContaining({ san: 'e5', fen: AFTER_E5, isOpponentResponse: true }),
          ],
        },
      ])
      expect(res.body[0].moves[1].parentId).toBe(res.body[0].moves[0].id)
    })

    it('gives the line of the sheet instead, played out, even for a tutorial or a closed course', async () => {
      const course = await openingWithLine('kings-pawn', { accessMode: 'PAID', freeLessonCount: 0 })
      const tutorial = await ctx.prisma.opening.create({ data: { name: 'tutorial', slug: 'tutorial', isTutorial: true } })
      const sheet = { promise: 'Uma promessa', audience: 'Quem começa', outcomes: ['a', 'b', 'c'], cover: '1.e4 e5 2.Bc4', replies: { '1...e5': 54 } }
      await writeCourseSheet(ctx.prisma as unknown as PrismaService, course.id, sheet)
      await writeCourseSheet(ctx.prisma as unknown as PrismaService, tutorial.id, sheet)

      const { body } = await request(app.getHttpServer()).get('/api/openings/covers').expect(200)
      expect(body).toHaveLength(2)
      for (const cover of body) {
        expect(cover).toMatchObject({ initialFen: null, chosen: true, branch: null })
        expect(cover.moves.map((move: { san: string; isOpponentResponse: boolean }) => [move.san, move.isOpponentResponse])).toEqual([
          ['e4', false],
          ['e5', true],
          ['Bc4', false],
        ])
      }
      const list = await request(app.getHttpServer()).get('/api/openings').expect(200)
      expect(list.body[0]).toMatchObject({ description: 'Uma promessa', audience: 'Quem começa', outcomes: ['a', 'b', 'c'], replies: { '1...e5': 54 } })
    })

    it('says how long a lesson takes from what is in it, and leaves the variations out', async () => {
      await openingWithLine('kings-pawn')
      const comment = Array.from({ length: 400 }, () => 'palavra').join(' ')
      await ctx.prisma.move.updateMany({ where: { san: { in: ['e4', 'c5'] } }, data: { coachInsights: { comment } } })

      const { body } = await request(app.getHttpServer()).get('/api/openings/kings-pawn').expect(200)
      // Two lessons, 400 words and 2 moves on the main line: 1 + (2 + 0.2) / 2 minutes, rounded up.
      expect(body).toMatchObject({ minutesPerLesson: 3, replies: {} })
    })

    it('leaves out a paid course with no free lesson', async () => {
      await openingWithLine('closed-course', { accessMode: 'PAID', freeLessonCount: 0 })
      const sample = await openingWithLine('sampled-course', { accessMode: 'PAID', freeLessonCount: 1 })

      const res = await request(app.getHttpServer()).get('/api/openings/covers')

      expect(res.status).toBe(200)
      expect(res.body.map((cover: { openingId: string }) => cover.openingId)).toEqual([sample.id])
    })
  })

  describe('DELETE /api/openings/:id (admin gate)', () => {
    const http = () => app.getHttpServer()

    async function createOpening(): Promise<string> {
      const opening = await ctx.prisma.opening.create({
        data: { name: 'Italian Game', slug: 'italian-game', styleTags: [] },
      })
      return opening.id
    }

    async function tokenFor(role: 'STUDENT' | 'ADMIN'): Promise<string> {
      const email = `${role.toLowerCase()}@example.com`
      await request(http()).post('/api/auth/register').send({ email, password: 'securepass123', name: role })
      if (role === 'ADMIN') {
        await ctx.prisma.user.update({ where: { email }, data: { role: 'ADMIN' } })
      }
      const login = await request(http()).post('/api/auth/login').send({ email, password: 'securepass123' })
      return login.body.token
    }

    it('without token → 401', async () => {
      const id = await createOpening()
      const res = await request(http()).delete(`/api/openings/${id}`)
      expect(res.status).toBe(401)
    })

    it('as STUDENT → 403', async () => {
      const id = await createOpening()
      const token = await tokenFor('STUDENT')
      const res = await request(http()).delete(`/api/openings/${id}`).set('Authorization', `Bearer ${token}`)
      expect(res.status).toBe(403)
    })

    it('as ADMIN → 204 and removes the opening', async () => {
      const id = await createOpening()
      const token = await tokenFor('ADMIN')
      const res = await request(http()).delete(`/api/openings/${id}`).set('Authorization', `Bearer ${token}`)
      expect(res.status).toBe(204)
      expect(await ctx.prisma.opening.findUnique({ where: { id } })).toBeNull()
    })
  })
})
