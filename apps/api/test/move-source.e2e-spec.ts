import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { IngestStudy, type IContentRepository, type ICoachService, type IEngineService, type IngestStudyData } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { writeCoursePgn } from '../src/infrastructure/course-pgn'
import { applyInPlaceUpdate, applyTextUpdate, isEmptyPlan, loadStoredOpening, planInPlaceUpdate, planTextUpdate } from '../src/infrastructure/repositories/content-in-place'

const LESSON = 'https://video.exemplo.com/watch?v=abc'
const TALK = 'https://www.youtube.com/watch?v=aaaaaaaaaaa'
const chapter = (title: string, moves: string) => `[Event "${title}"]\n[StudyName "Aula do Professor Exemplo"]\n[ChapterName "${title}"]\n[Orientation "white"]\n\n${moves} *\n`
const course = (first: string) => [chapter('Aberta', first), chapter('Aberta | Crítica: e agora?', `{E agora?} 1. e4 {Isso. [%src ${TALK} 30]}`)].join('\n')

const PLAIN = course('1. e4 {O centro.} e5 {Espelham.} 2. Nf3 {Ataca e5.} (2. Bc4 {Mira f7.}) 2... Nc6')
const WITH_VIDEO = course(
  `1. e4 {O centro. [%cal Ge2e4] [%src ${LESSON} 246 "Peão %5Bbranco%5D no centro, 100%25 das vezes: %22domine%22"] [%share 0.6]} e5 {Espelham.} ` +
    `2. Nf3 {Ataca e5. [%src ${TALK} 3735]} (2. Bc4 {Mira f7. [%src ${LESSON} 12 "O bispo mira f7."]}) 2... Nc6 {[%src ${LESSON} 0]}`,
)
const QUOTE = 'Peão [branco] no centro, 100% das vezes: "domine"'

const engine: IEngineService = { getEvaluationsBatch: async () => ({}) }
const coach: ICoachService = { generateExplanationsBatch: async () => ({}) }

async function parse(pgn: string): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = { countProgress: async () => 0, upsertStudy: async (data) => (captured.push(data), { id: 'x', name: data.openingName }) }
  await new IngestStudy(new PgnParserService(), engine, coach, repo).execute(pgn, { useAuthorComments: true })
  return captured[0]
}

describe('Move source (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })
  beforeEach(() => resetDatabase(ctx.prisma))
  afterAll(() => app.close())

  const importStudy = (pgn: string) =>
    new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository)).execute(pgn, { useAuthorComments: true })

  async function stored() {
    const opening = await loadStoredOpening(ctx.prisma, 'aula-do-professor-exemplo')
    if (!opening) throw new Error('study not imported')
    return opening
  }

  // What the lesson answers of each exercise: the theory, its practice and the cards.
  async function served(): Promise<[string, unknown][][]> {
    const { body: session } = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'student@example.com', password: 'securepass123', name: 'Student' })
    const lesson = await ctx.prisma.lesson.findFirstOrThrow()
    const { body } = await request(app.getHttpServer()).get(`/api/lessons/${lesson.id}`).set('Authorization', `Bearer ${session.token}`).expect(200)
    const notes = (exercise: { moves: { san: string; coachInsights: unknown }[] }) => exercise.moves.map((m) => [m.san, m.coachInsights])
    return body.exercises.map(notes)
  }

  it('serves each video beside the comment it explains, and the practice has none', async () => {
    await importStudy(WITH_VIDEO)
    const [theory, practice, card] = await served()
    expect(theory).toEqual([
      ['e4', { comment: 'O centro.', theme: 'Autor', source: { url: LESSON, start: 246, quote: QUOTE } }],
      ['e5', { comment: 'Espelham.', theme: 'Autor' }],
      ['Nf3', { comment: 'Ataca e5.', theme: 'Autor', source: { url: TALK, start: 3735 } }],
      ['Nc6', { comment: '', theme: 'Autor', source: { url: LESSON, start: 0 } }],
      ['Bc4', { comment: 'Mira f7.', theme: 'Autor', source: { url: LESSON, start: 12, quote: 'O bispo mira f7.' } }],
    ])
    expect(practice.every(([, insights]) => insights === null)).toBe(true)
    expect(card).toEqual([['e4', { comment: 'Isso.', theme: 'Autor', source: { url: TALK, start: 30 } }]])
  })

  it('leaves a course without videos as it was', async () => {
    await importStudy(chapter('Aberta', '1. e4 {O centro.} e5'))
    expect((await served())[0]).toEqual([['e4', { comment: 'O centro.', theme: 'Autor' }], ['e5', null]])
  })

  it('exports what it imported: imported again, it is the same course', async () => {
    await importStudy(WITH_VIDEO)
    const pgn = writeCoursePgn(await stored())
    expect(isEmptyPlan(planInPlaceUpdate(await stored(), await parse(pgn)))).toBe(true)

    await resetDatabase(ctx.prisma)
    await importStudy(pgn)
    expect(writeCoursePgn(await stored())).toBe(pgn)
  })

  it('refuses a mark it cannot read, naming the move', async () => {
    await expect(parse(course('1. e4 e5 2. Nf3 Nc6 {Defende. [%src https://video.exemplo.com/a 4:06]}'))).rejects.toThrow('2... Nc6')
    await expect(parse(course('1. e4 {Centro. [%src http://video.exemplo.com/a 246]}'))).rejects.toThrow('1. e4: o endereço do vídeo precisa começar com https://')
    await expect(parse(course(`1. e4 {[%src ${LESSON} 1] [%src ${TALK} 2]}`))).rejects.toThrow('1. e4')
    // An unescaped bracket ends the mark in the middle of the sentence.
    await expect(parse(course(`1. e4 {[%src ${LESSON} 1 "peão [branco] no centro"]}`))).rejects.toThrow('1. e4')
  })

  it('an update in place brings the videos, says which moves got one and keeps the progress', async () => {
    await importStudy(PLAIN)
    const before = await stored()
    const user = await ctx.prisma.user.create({ data: { email: 'aluno@example.com', name: 'Aluno' } })
    await ctx.prisma.userProgress.create({ data: { userId: user.id, exerciseId: before.lessons[0].exercises[1].id, repetitions: 2, interval: 6 } })

    const plan = planInPlaceUpdate(before, await parse(WITH_VIDEO))
    const theory = plan.exercises.find((e) => e.label.endsWith('Theory'))!
    expect(theory.comments).toEqual([])
    expect(theory.sources.map((s) => s.at)).toEqual(['e4', 'e4 e5 Nf3', 'e4 e5 Nf3 Nc6', 'e4 e5 Bc4'])
    expect(theory.sources[1]).toEqual({ at: 'e4 e5 Nf3', before: null, after: `[%src ${TALK} 3735]` })

    await applyInPlaceUpdate(ctx.prisma, plan, { pgn: WITH_VIDEO, current: PLAIN })
    expect(isEmptyPlan(planInPlaceUpdate(await stored(), await parse(WITH_VIDEO)))).toBe(true)
    expect(await ctx.prisma.userProgress.count()).toBe(1)
  })

  it('the text mode moves a video without touching the move rows', async () => {
    await importStudy(WITH_VIDEO)
    const ids = async () => (await stored()).lessons.flatMap((l) => l.exercises.flatMap((e) => e.moves.map((m) => m.id)))
    const rows = await ids()
    const plan = planTextUpdate(await stored(), await parse(WITH_VIDEO.replace(`${TALK} 3735`, `${TALK} 3740`)))
    expect(plan.moves.map(({ at, before, after }) => [at, before.source, after.source])).toEqual([['e4 e5 Nf3', `[%src ${TALK} 3735]`, `[%src ${TALK} 3740]`]])
    await applyTextUpdate(ctx.prisma, plan)
    expect(await ids()).toEqual(rows)
    expect((await stored()).lessons[0].exercises[0].moves[2].coachInsights).toMatchObject({ comment: 'Ataca e5.', source: { start: 3740 } })
  })
})
