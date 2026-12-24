import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { IngestStudy, type IContentRepository, type IngestStudyData } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { writeCoursePgn } from '../src/infrastructure/course-pgn'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { applyInPlaceUpdate, isEmptyPlan, loadStoredOpening, planInPlaceUpdate } from '../src/infrastructure/repositories/content-in-place'

const AFTER_NF6 = 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3'
const AFTER_BC5 = 'rnbqk1nr/pppp1ppp/8/2b1p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3'
const AFTER_NC6 = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3'

const chapter = (title: string, moves: string, { fen, key }: { fen?: string; key?: string } = {}) =>
  `[Event "${title}"]\n[StudyName "Curso"]\n[ChapterName "${title}"]\n[Orientation "white"]\n${key ? `[LessonKey "${key}"]\n` : ''}${fen ? `[SetUp "1"]\n[FEN "${fen}"]\n` : ''}\n${moves} *\n`

const BERLIN = '1. e4 e5 2. Bc4 Nf6 3. d3'
const CLASSICAL = '1. e4 e5 2. Bc4 Bc5 3. Nf3'
const KNIGHT = '1. e4 e5 2. Bc4 Nc6 3. Nf3'
const berlin = chapter('Berlinense', BERLIN)
const trap = (lesson: string) => chapter(`${lesson} | Armadilha: 2...Cf6?`, '{Puna.} 3. d3 {Isso.}', { fen: AFTER_NF6 })
const classical = chapter('Clássica', CLASSICAL)
const critical = chapter('Clássica | Crítica: após 2...Bc5', '{E agora?} 3. Nf3 {Isso.}', { fen: AFTER_BC5 })
const pgnOf = (...chapters: string[]) => chapters.join('\n')
const V1 = pgnOf(berlin, trap('Berlinense'), classical, critical)

const engine = { getEvaluationsBatch: async () => ({}) }
const coach = { generateExplanationsBatch: async () => ({}) }

async function parse(pgn: string): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = { countProgress: async () => 0, upsertStudy: async (data) => (captured.push(data), { id: 'x', name: data.openingName }) }
  await new IngestStudy(new PgnParserService(), engine, coach, repo).execute(pgn, { useAuthorComments: true })
  return captured[0]
}

describe('Versions of a published course (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string
  let progress: object[]

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })
  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    await new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository)).execute(V1, { useAuthorComments: true })
    token = (await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'aluno@example.com', password: 'securepass123', name: 'Aluno' })).body.token
    const { id: userId } = await ctx.prisma.user.findFirstOrThrow()
    const exercises = await ctx.prisma.exercise.findMany({ select: { id: true }, orderBy: { id: 'asc' } })
    await ctx.prisma.userProgress.createMany({ data: exercises.map((e, i) => ({ userId, exerciseId: e.id, repetitions: i, interval: i, nextReview: new Date(Date.UTC(2026, 0, i + 1)) })) })
    progress = await allProgress()
  })
  afterAll(() => app.close())

  const stored = async () => (await loadStoredOpening(ctx.prisma, 'curso'))!
  const allProgress = () => ctx.prisma.userProgress.findMany({ orderBy: { id: 'asc' } })
  const get = async (path: string) => (await request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${token}`)).body
  const lessonsShown = async (): Promise<{ id: string; title: string }[]> => (await get('/api/openings/curso')).lessons
  const cardsDue = async (): Promise<string[]> => (await get('/api/progress/reviews/due')).map((r: { exercise: { title: string } }) => r.exercise.title)

  // Applies a version and checks what must hold for every one of them.
  async function publish(pgn: string) {
    const before = await stored()
    const plan = planInPlaceUpdate(before, await parse(pgn))
    await applyInPlaceUpdate(ctx.prisma, plan, { pgn, current: writeCoursePgn(before) })
    expect(await allProgress()).toEqual(progress)
    expect(isEmptyPlan(planInPlaceUpdate(await stored(), await parse(pgn)))).toBe(true)
    return plan
  }

  it('renames and reorders lessons', async () => {
    const [first, second] = await lessonsShown()
    const plan = await publish(pgnOf(classical, critical, chapter('Defesa Berlinense', BERLIN), trap('Defesa Berlinense')))
    expect(plan.newLessons).toEqual([])
    expect((await lessonsShown()).map((l) => [l.id, l.title])).toEqual([[second.id, 'Clássica'], [first.id, 'Defesa Berlinense']])
    expect((await cardsDue()).sort()).toEqual(['Armadilha: 2...Cf6?', 'Clássica - Practice', 'Defesa Berlinense - Practice'])
  })

  it('follows the key when title and moves change together', async () => {
    const [first] = await lessonsShown()
    const pgn = writeCoursePgn(await stored())
    expect(pgn).toContain('[LessonKey "berlinense"]')
    const longer = chapter('Berlinense com d6', `${BERLIN} d6 4. Nf3`, { key: 'berlinense' })
    await publish(pgnOf(longer, trap('Berlinense com d6'), classical, critical))
    expect((await lessonsShown())[0]).toMatchObject({ id: first.id, title: 'Berlinense com d6' })
  })

  it('adds a card and a lesson', async () => {
    const added = pgnOf(
      berlin,
      trap('Berlinense'),
      chapter('Do cavalo', KNIGHT),
      classical,
      critical,
      chapter('Clássica | Crítica: após 2...Cc6', '{E aqui?} 3. Nf3 {Isso.}', { fen: AFTER_NC6 }),
    )
    const plan = await publish(added)
    expect(plan.newLessons.map((l) => l.title)).toEqual(['Do cavalo'])
    expect(plan.newExercises.map((e) => e.label)).toEqual(['Clássica › Crítica: após 2...Cc6'])
    expect((await lessonsShown()).map((l) => l.title)).toEqual(['Berlinense', 'Do cavalo', 'Clássica'])
  })

  it('hides a lesson that left, and brings it back with its progress', async () => {
    const [first] = await lessonsShown()
    const plan = await publish(pgnOf(classical, critical))
    expect(plan.retiredLessons.map((l) => l.title)).toEqual(['Berlinense'])
    expect((await lessonsShown()).map((l) => l.title)).toEqual(['Clássica'])
    expect(await cardsDue()).toEqual(['Clássica - Practice'])
    expect((await get('/api/progress/profile')).reviews.due).toBe(1)
    await request(app.getHttpServer()).get(`/api/lessons/${first.id}`).set('Authorization', `Bearer ${token}`).expect(404)

    // Back to the first release, as the script does with --versao 1.
    const releases = await ctx.prisma.courseRelease.findMany({ orderBy: { number: 'asc' } })
    expect(releases.map((r) => r.number)).toEqual([1, 2])
    await publish(releases[0].pgn)
    expect((await lessonsShown()).map((l) => l.title)).toEqual(['Berlinense', 'Clássica'])
    expect((await lessonsShown())[0].id).toBe(first.id)
    expect(await cardsDue()).toHaveLength(3)
    expect(await ctx.prisma.courseRelease.count()).toBe(3)
  })

  it('keeps a card that moved to another lesson, even a new one', async () => {
    const cardId = (await ctx.prisma.exercise.findFirstOrThrow({ where: { cardKind: 'TRAP' } })).id
    const plan = await publish(pgnOf(berlin, classical, critical, chapter('Armadilhas', KNIGHT), trap('Armadilhas')))
    expect(plan.retiredExercises).toEqual([])
    const card = await ctx.prisma.exercise.findUniqueOrThrow({ where: { id: cardId }, include: { lesson: true } })
    expect(card.lesson.title).toBe('Armadilhas')
  })
})
