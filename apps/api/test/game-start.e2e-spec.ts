import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { ChessWrapper } from '../src/infrastructure/chess'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const fail = (message: string): never => {
  throw new Error(message)
}

type Line = { branch: string | null; line: string; from?: string }

describe('Where a game of a course begins (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    const { body } = await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'aluno@example.com', password: 'securepass123', name: 'Aluno' })
    token = body.token
  })

  afterAll(() => app.close())

  // A course of the invented "Professor Exemplo"; each lesson with the practice of its line.
  async function createCourse(slug: string, color: 'white' | 'black', lessons: Line[], data: object = {}) {
    const opening = await ctx.prisma.opening.create({
      data: {
        name: 'Italiana do Professor Exemplo',
        slug,
        styleTags: [],
        ...data,
        lessons: { create: lessons.map(({ branch }, i) => ({ title: `Lição ${i + 1}`, order: i + 1, branch })) },
      },
      include: { lessons: { orderBy: { order: 'asc' } } },
    })
    const ids: { lessonId: string; exerciseId: string }[] = []
    for (const [i, lesson] of opening.lessons.entries()) {
      const { line, from } = lessons[i]
      const exercise = await ctx.prisma.exercise.create({ data: { title: lesson.title, type: 'PRACTICE', lessonId: lesson.id, initialFen: from ?? null } })
      let fen = from ?? ChessWrapper.STARTING_FEN
      let parentId: string | null = null
      for (const san of line.split(' ')) {
        const own = (fen.split(' ')[1] === 'w') === (color === 'white')
        fen = ChessWrapper.playMove(fen, san)?.newFen ?? fail(`${san} não é possível em ${fen}`)
        const move: { id: string } = await ctx.prisma.move.create({ data: { san, fen, parentId, exerciseId: exercise.id, isOpponentResponse: !own } })
        parentId = move.id
      }
      ids.push({ lessonId: lesson.id, exerciseId: exercise.id })
    }
    return ids
  }

  const start = (slug: string, { lesson, as = token }: { lesson?: string; as?: string | null } = {}) => {
    const call = request(app.getHttpServer()).get(`/api/openings/${slug}/game-start`).query(lesson ? { lesson } : {})
    return as ? call.set('Authorization', `Bearer ${as}`) : call
  }
  const finish = (exerciseId: string) =>
    request(app.getHttpServer())
      .post(`/api/progress/${exerciseId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ mistakes: 0, pieceHints: 0, revealedMoves: 0 })
      .expect((res) => expect(res.status).toBeLessThan(300))

  const ITALIAN: Line[] = [
    { branch: '3...Bc5', line: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3' },
    { branch: '3...Bc5', line: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 d6 d4' },
    { branch: '3...Cf6', line: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O' },
  ]

  it('starts a course of another author where the lessons of the studied branch part', async () => {
    const [first] = await createCourse('italiana-exemplo', 'white', ITALIAN)
    await finish(first.exerciseId)
    const { body } = await start('italiana-exemplo').expect(200)
    expect(body).toEqual({ color: 'white', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'] })
  })

  it('counts the lesson just played, for a visitor or a run not saved yet', async () => {
    const [, , third] = await createCourse('italiana-exemplo', 'white', ITALIAN)
    const { body } = await start('italiana-exemplo', { lesson: third.lessonId, as: null }).expect(200)
    // The only lesson of its branch: two moves of the student.
    expect(body).toEqual({ color: 'white', line: ['e4', 'e5', 'Nf3'] })
  })

  it('gives nothing away of a branch the reader has not been through, nor of a paid lesson', async () => {
    const paid = await createCourse('italiana-exemplo', 'white', ITALIAN, { accessMode: 'PAID', freeLessonCount: 1 })
    await start('italiana-exemplo').expect(404)
    await start('italiana-exemplo', { lesson: paid[2].lessonId }).expect(404)
    await start('italiana-exemplo', { lesson: paid[0].lessonId }).expect(200)
  })

  it('puts the student on the side the course teaches', async () => {
    const [only] = await createCourse('siciliana-exemplo', 'black', [{ branch: null, line: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6' }])
    await finish(only.exerciseId)
    expect((await start('siciliana-exemplo').expect(200)).body).toEqual({ color: 'black', line: ['e4', 'c5', 'Nf3', 'd6'] })
  })

  it('keeps the positions chosen by hand for the courses of the house, also under the family', async () => {
    const [first] = await createCourse(
      'defesa-francesa-equilibrado',
      'black',
      [{ branch: '2.d4', line: 'e4 e6 d4 d5 e5 c5 c3 Nc6' }],
      { family: 'defesa-francesa', style: 'BALANCED' },
    )
    await finish(first.exerciseId)
    for (const slug of ['defesa-francesa', 'defesa-francesa-equilibrado']) {
      expect((await start(slug).expect(200)).body).toEqual({ color: 'black', line: ['e4', 'e6', 'd4', 'd5'] })
    }
  })

  it('has no game for an endgame book', async () => {
    const [ending] = await createCourse('finais-exemplo', 'white', [{ branch: null, line: 'Kd5 Kf7 Kd6 Kf8', from: '4k3/8/8/8/3KP3/8/8/8 w - - 0 1' }])
    await finish(ending.exerciseId)
    await start('finais-exemplo').expect(404)
  })
})
