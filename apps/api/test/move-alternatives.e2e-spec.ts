import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { IngestStudy, type IContentRepository, type ICoachService, type IEngineService, type IngestStudyData } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { applyAlternatives, planAlternatives, type MeasuredPosition } from '../src/infrastructure/repositories/alternatives-backfill'
import { applyTextUpdate, loadStoredOpening, planInPlaceUpdate, planTextUpdate } from '../src/infrastructure/repositories/content-in-place'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'

const study = (moves: string) => `[Event "Aberta"]\n[StudyName "Peão do rei"]\n[ChapterName "Aberta"]\n[Orientation "white"]\n\n${moves} *\n`
const PLAIN = study('1. e4 {O centro.} e5 {Espelham.} 2. Nf3 {Ataca e5.}')
const TAGGED = study('1. e4 {O centro. [%also d4:0.3,Nf3:0.04]} e5 {Espelham.} 2. Nf3 {Ataca e5. [%also Nc3:0.05] [%miss Qh5:0.1:1.2:Nc6/Bc4/g6]}')

const engine: IEngineService = { getEvaluationsBatch: async () => ({}) }
const coach: ICoachService = { generateExplanationsBatch: async () => ({}) }

async function parse(pgn: string): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = { countProgress: async () => 0, upsertStudy: async (data) => (captured.push(data), { id: 'x', name: data.openingName }) }
  await new IngestStudy(new PgnParserService(), engine, coach, repo).execute(pgn, { useAuthorComments: true })
  return captured[0]
}

describe('Move alternatives (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })
  beforeEach(() => resetDatabase(ctx.prisma))
  afterAll(() => app.close())

  const importStudy = (pgn: string, tutorial = false) =>
    new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository)).execute(pgn, { useAuthorComments: true, tutorial })

  async function stored() {
    const opening = await loadStoredOpening(ctx.prisma, 'peao-do-rei')
    if (!opening) throw new Error('study not imported')
    return opening
  }

  const practiceMoves = async () => (await stored()).lessons[0].exercises.find((e) => e.type === 'PRACTICE')!.moves

  it('reads them from the PGN and serves them with the lesson', async () => {
    await importStudy(TAGGED)
    const { body: session } = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'student@example.com', password: 'securepass123', name: 'Student' })
    const lesson = await ctx.prisma.lesson.findFirstOrThrow()
    const { body } = await request(app.getHttpServer()).get(`/api/lessons/${lesson.id}`).set('Authorization', `Bearer ${session.token}`).expect(200)

    const practice = body.exercises.find((e: { type: string }) => e.type === 'PRACTICE')
    expect(practice.moves.map((m: { alternatives: unknown }) => m.alternatives)).toEqual([
      { also: [{ san: 'd4', share: 0.3 }, { san: 'Nf3', share: 0.04 }], miss: [] },
      null,
      { also: [{ san: 'Nc3', share: 0.05 }], miss: [{ san: 'Qh5', share: 0.1, loss: 1.2, line: ['Nc6', 'Bc4', 'g6'] }] },
    ])
    // The tags are data, never words the student reads.
    const theory = body.exercises.find((e: { type: string }) => e.type === 'THEORY')
    expect(theory.moves.map((m: { coachInsights: { comment: string } }) => m.coachInsights.comment)).toEqual(['O centro.', 'Espelham.', 'Ataca e5.'])
  })

  it('refuses a study whose alternatives are not legal in the position', async () => {
    await expect(parse(study('1. e4 {[%also Nf6:0.3]}'))).rejects.toThrow('Nf6')
  })

  const MEASURED: MeasuredPosition[] = [
    { fen: START, moves: [{ san: 'e4', share: 0.6, eval: 0.3, pv: ['e4', 'e5'] }, { san: 'd4', share: 0.3, eval: 0.3, pv: ['d4', 'd5'] }] },
    {
      // Another move order: only the counters differ.
      fen: AFTER_E5.replace('0 2', '3 9'),
      moves: [
        { san: 'Nf3', share: 0.7, eval: 0.3, pv: ['Nf3', 'Nc6'] },
        { san: 'Nc3', share: 0.05, eval: 0.1, pv: ['Nc3', 'Nf6'] },
        { san: 'Ke2', share: 0.06, eval: -0.9, pv: ['Ke2', 'd5', 'exd5', 'Qxd5'] },
      ],
    },
  ]

  it('fills a course already imported, without touching ids, and finds nothing the second time', async () => {
    await importStudy(PLAIN)
    const before = await stored()
    await applyAlternatives(ctx.prisma, await planAlternatives(ctx.prisma, MEASURED))

    expect((await practiceMoves()).map((m) => m.alternatives)).toEqual([
      { also: [{ san: 'd4', share: 0.3 }], miss: [] },
      null,
      { also: [{ san: 'Nc3', share: 0.05 }], miss: [{ san: 'Ke2', share: 0.06, loss: 1.2, line: ['d5', 'exd5', 'Qxd5'] }] },
    ])
    const ids = (opening: typeof before) => opening.lessons.flatMap((l) => l.exercises.flatMap((e) => e.moves.map((m) => m.id)))
    expect(ids(await stored())).toEqual(ids(before))
    expect((await planAlternatives(ctx.prisma, MEASURED)).map((p) => p.changes)).toEqual([[]])
  })

  it('leaves a tutorial alone, even from the same position', async () => {
    await importStudy(PLAIN, true)
    expect(await planAlternatives(ctx.prisma, MEASURED)).toEqual([])
  })

  it('an update in place keeps the stored ones when the PGN has none, and follows a PGN that has', async () => {
    await importStudy(PLAIN)
    await applyAlternatives(ctx.prisma, await planAlternatives(ctx.prisma, MEASURED))
    expect(planInPlaceUpdate(await stored(), await parse(PLAIN)).exercises).toEqual([])

    const plan = planTextUpdate(await stored(), await parse(TAGGED))
    expect(plan.moves.map((m) => m.at)).toEqual(['e4', 'e4 e5 Nf3', 'e4', 'e4 e5 Nf3'])
    await applyTextUpdate(ctx.prisma, plan)
    expect((await practiceMoves())[2].alternatives).toEqual({
      also: [{ san: 'Nc3', share: 0.05 }],
      miss: [{ san: 'Qh5', share: 0.1, loss: 1.2, line: ['Nc6', 'Bc4', 'g6'] }],
    })
  })
})
