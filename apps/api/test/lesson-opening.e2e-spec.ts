import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { IngestStudy, type IContentRepository, type IngestStudyData, type LessonDetail } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { writeCoursePgn } from '../src/infrastructure/course-pgn'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { applyInPlaceUpdate, isEmptyPlan, loadStoredOpening, planInPlaceUpdate } from '../src/infrastructure/repositories/content-in-place'

const PROMISE = 'Você sai com o bispo em c4 e o rei seguro.'
const lesson = (title: string, moves: string, promise?: string) =>
  `[Event "${title}"]\n[StudyName "Curso"]\n[ChapterName "${title}"]\n[Orientation "white"]\n${promise === undefined ? '' : `[Promise "${promise}"]\n`}\n${moves} *\n`

const course = (promise?: string) =>
  [
    lesson('Um', '1. e4 e5 2. Bc4 Bc5 3. Nf3', promise),
    lesson('Dois', '1. e4 e5 2. Bc4 Nf6 (2... Bc5 3. Nf3) 3. d3 Nc6 4. Nf3'),
    lesson('Três', '1. e4 e5 2. Bc4 Nf6 3. d3 Bc5 4. Nf3 O-O 5. c3 d6 6. O-O'),
  ].join('\n')

const engine = { getEvaluationsBatch: async () => ({}) }
const coach = { generateExplanationsBatch: async () => ({}) }

async function parse(pgn: string): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = { countProgress: async () => 0, upsertStudy: async (data) => (captured.push(data), { id: 'x', name: data.openingName }) }
  await new IngestStudy(new PgnParserService(), engine, coach, repo).execute(pgn, { useAuthorComments: true })
  return captured[0]
}

describe('What a lesson says before its first move (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })
  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    await new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository)).execute(course(PROMISE), { useAuthorComments: true })
    const register = await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'student@example.com', password: 'securepass123', name: 'Student' })
    token = register.body.token
  })
  afterAll(() => app.close())

  async function stored() {
    const opening = await loadStoredOpening(ctx.prisma, 'curso')
    if (!opening) throw new Error('course not imported')
    return opening
  }
  const promises = async () => (await stored()).lessons.map((l) => l.promise)
  async function open(title: string): Promise<LessonDetail> {
    const { id } = await ctx.prisma.lesson.findFirstOrThrow({ where: { title } })
    return (await request(app.getHttpServer()).get(`/api/lessons/${id}`).set('Authorization', `Bearer ${token}`).expect(200)).body
  }
  async function practise(title: string) {
    const practice = (await open(title)).exercises.find((e) => e.type === 'PRACTICE')!
    await request(app.getHttpServer())
      .post(`/api/progress/${practice.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ mistakes: 0, pieceHints: 0, revealedMoves: 0 })
      .expect(201)
  }

  it('returns the promise, or null for a lesson without one, and exports it', async () => {
    expect((await open('Um')).promise).toBe(PROMISE)
    expect((await open('Dois')).promise).toBeNull()
    const pgn = writeCoursePgn(await stored())
    expect(pgn.match(/\[Promise/g)).toHaveLength(1)
    expect(isEmptyPlan(planInPlaceUpdate(await stored(), await parse(pgn)))).toBe(true)
  })

  it('refuses a promise longer than the limit', async () => {
    await expect(parse(course('a'.repeat(91)))).rejects.toThrow('91 letras')
  })

  it('writes the promise in place, keeps it when the file does not say, and takes it out when it is empty', async () => {
    const update = async (promise?: string) => {
      const plan = planInPlaceUpdate(await stored(), await parse(course(promise)))
      await applyInPlaceUpdate(ctx.prisma, plan, { pgn: 'after', current: 'before' })
      return plan
    }
    expect((await update('Outra frase.')).lessons).toHaveLength(1)
    expect(await promises()).toEqual(['Outra frase.', null, null])
    expect(isEmptyPlan(await update())).toBe(true)
    expect(await promises()).toEqual(['Outra frase.', null, null])
    await update('')
    expect(await promises()).toEqual([null, null, null])
  })

  it('says how much of the line the student already practised in the other lessons', async () => {
    expect((await open('Três')).knownMoves).toBe(0)

    await practise('Um')
    expect((await open('Dois')).knownMoves).toBe(2) // 1.e4 e5: 2.Bc4 is shared too, but three moves stay to play
    await practise('Dois')
    expect((await open('Dois')).knownMoves).toBe(2) // its own practice does not count
    expect((await open('Três')).knownMoves).toBe(5) // 2...Nf6 3.d3

    await practise('Três')
    expect((await open('Um')).knownMoves).toBe(0) // the first of the course is played whole
  })
})
