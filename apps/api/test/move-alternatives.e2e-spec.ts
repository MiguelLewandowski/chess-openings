import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { IngestStudy, type IContentRepository, type ICoachService, type IEngineService, type IngestStudyData, type MoveAlternatives } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { writeCoursePgn } from '../src/infrastructure/course-pgn'
import { applyAlternatives, planAlternatives, type MeasuredPosition } from '../src/infrastructure/repositories/alternatives-backfill'
import { applyTextUpdate, loadStoredOpening, planInPlaceUpdate, planTextUpdate } from '../src/infrastructure/repositories/content-in-place'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'

const study = (moves: string) => `[Event "Aberta"]\n[StudyName "Peão do rei"]\n[ChapterName "Aberta"]\n[Orientation "white"]\n\n${moves} *\n`
const PLAIN = study('1. e4 {O centro.} e5 {Espelham.} 2. Nf3 {Ataca e5.}')
const TAGGED = study(
  '1. e4 {O centro. [%also d4:0.3,Nf3:0.04] [%share 0.6]} e5 {Espelham. [%share 0.45]} ' +
    '2. Nf3 {Ataca e5. [%also Nc3:0.05] [%miss Qh5:0.1:1.2:Nc6/Bc4/g6] [%slip d3:0.08:0.4:Nf6] [%why Qh5: A dama sai cedo, e o cavalo a ataca. | d3: Fecha o bispo.]}',
)
const NF3_TAGGED = {
  also: [{ san: 'Nc3', share: 0.05 }],
  miss: [{ san: 'Qh5', share: 0.1, loss: 1.2, line: ['Nc6', 'Bc4', 'g6'], why: 'A dama sai cedo, e o cavalo a ataca.' }],
  slip: [{ san: 'd3', share: 0.08, loss: 0.4, line: ['Nf6'], why: 'Fecha o bispo.' }],
}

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
      NF3_TAGGED,
    ])
    expect(practice.moves.map((m: { share: unknown }) => m.share)).toEqual([0.6, 0.45, null])
    // The tags are data, never words the student reads.
    const theory = body.exercises.find((e: { type: string }) => e.type === 'THEORY')
    expect(theory.moves.map((m: { coachInsights: { comment: string } }) => m.coachInsights.comment)).toEqual(['O centro.', 'Espelham.', 'Ataca e5.'])
  })

  it('refuses a study whose alternatives are not legal in the position', async () => {
    await expect(parse(study('1. e4 {[%also Nf6:0.3]}'))).rejects.toThrow('Nf6')
  })

  it('exports what it imported, marks included', async () => {
    await importStudy(TAGGED)
    const back = await parse(writeCoursePgn(await stored()))
    expect(planInPlaceUpdate(await stored(), back).exercises).toEqual([])
  })

  const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
  const MEASURED: MeasuredPosition[] = [
    // Where the other side moves: only how often.
    { fen: AFTER_E4, games: 900, moves: [{ san: 'e5', share: 0.4512 }, { san: 'c5', share: 0.2 }] },
    { fen: START, moves: [{ san: 'e4', share: 0.6, eval: 0.3, pv: ['e4', 'e5'] }, { san: 'd4', share: 0.3, eval: 0.3, pv: ['d4', 'd5'] }] },
    {
      // Another move order: only the counters differ.
      fen: AFTER_E5.replace('0 2', '3 9'),
      moves: [
        { san: 'Nf3', share: 0.7, eval: 0.3, pv: ['Nf3', 'Nc6'] },
        { san: 'Nc3', share: 0.05, eval: 0.1, pv: ['Nc3', 'Nf6'] },
        { san: 'Ke2', share: 0.06, eval: -0.9, pv: ['Ke2', 'd5', 'exd5', 'Qxd5'] },
        { san: 'd3', share: 0.08, eval: -0.1, pv: ['d3', 'Nf6'] },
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
      {
        also: [{ san: 'Nc3', share: 0.05 }],
        miss: [{ san: 'Ke2', share: 0.06, loss: 1.2, line: ['d5', 'exd5', 'Qxd5'] }],
        slip: [{ san: 'd3', share: 0.08, loss: 0.4, line: ['Nf6'] }],
      },
    ])
    expect((await practiceMoves()).map((m) => m.share)).toEqual([0.6, 0.451, 0.7])
    const ids = (opening: typeof before) => opening.lessons.flatMap((l) => l.exercises.flatMap((e) => e.moves.map((m) => m.id)))
    expect(ids(await stored())).toEqual(ids(before))
    expect((await planAlternatives(ctx.prisma, MEASURED)).map((p) => p.changes)).toEqual([[]])
  })

  it('keeps the reasons already written, and what nobody measured this time', async () => {
    await importStudy(TAGGED)
    await applyAlternatives(ctx.prisma, await planAlternatives(ctx.prisma, MEASURED.slice(2)))
    const [e4, e5, nf3] = await practiceMoves()
    expect(e4).toMatchObject({ alternatives: { also: [{ san: 'd4' }, { san: 'Nf3' }] }, share: 0.6 })
    expect(e5.share).toBe(0.45)
    expect(nf3.alternatives).toMatchObject({ miss: [{ san: 'Ke2' }], slip: [{ san: 'd3', loss: 0.4, why: 'Fecha o bispo.' }] })
  })

  it('records a measured position with nothing to tell, and no share from a handful of games', async () => {
    await importStudy(PLAIN)
    const quiet: MeasuredPosition[] = [{ fen: START, games: 12, moves: [{ san: 'e4', share: 0.9, eval: 0.3, pv: ['e4', 'e5'] }] }]
    const [plan] = await planAlternatives(ctx.prisma, quiet)
    expect(plan).toMatchObject({ measured: 2, unmeasured: 2, repliesWithout: 2 })
    await applyAlternatives(ctx.prisma, [plan])
    expect((await practiceMoves())[0]).toMatchObject({ alternatives: { also: [], miss: [] }, share: null })
  })

  it('leaves a tutorial alone, even from the same position, unless it is named', async () => {
    await importStudy(PLAIN, true)
    expect(await planAlternatives(ctx.prisma, MEASURED)).toEqual([])
    expect(await planAlternatives(ctx.prisma, MEASURED, 'peao-do-rei')).toMatchObject([{ measured: 4, unmeasured: 0 }])
  })

  it('takes answers ready for the move of the course, with their reasons and moves that end the game', async () => {
    const stalemate = study('1. Kb6 {Fecha o canto.}').replace('\n\n', '\n[SetUp "1"]\n[FEN "k7/8/8/1K6/8/8/8/2Q5 w - - 0 1"]\n\n')
    await importStudy(stalemate)
    const answer: MoveAlternatives = {
      also: [{ san: 'Ka6', share: 0 }],
      miss: [{ san: 'Qc7', share: 0, loss: 10, line: [], why: 'Afoga o rei preto: é empate.' }],
      slip: [{ san: 'Kb4', share: 0, loss: 0, line: ['Kb7'], why: 'Ainda ganha, mas solta o rei: são 4 lances a mais até o mate.' }],
    }
    await applyAlternatives(ctx.prisma, await planAlternatives(ctx.prisma, [{ fen: 'k7/8/8/1K6/8/8/8/2Q5 w - - 0 1', moves: [], answers: { Kb6: answer } }]))
    expect(await practiceMoves()).toMatchObject([{ san: 'Kb6', alternatives: answer, share: null }])
    // The exported PGN carries them too.
    expect(planInPlaceUpdate(await stored(), await parse(writeCoursePgn(await stored()))).exercises).toEqual([])
  })

  it('an update in place keeps the stored ones when the PGN has none, and follows a PGN that has', async () => {
    await importStudy(PLAIN)
    await applyAlternatives(ctx.prisma, await planAlternatives(ctx.prisma, MEASURED))
    expect(planInPlaceUpdate(await stored(), await parse(PLAIN)).exercises).toEqual([])

    const plan = planTextUpdate(await stored(), await parse(TAGGED))
    expect(plan.moves.map((m) => m.at)).toEqual(['e4', 'e4 e5', 'e4 e5 Nf3', 'e4', 'e4 e5', 'e4 e5 Nf3'])
    await applyTextUpdate(ctx.prisma, plan)
    expect((await practiceMoves())[2].alternatives).toEqual(NF3_TAGGED)
  })
})
