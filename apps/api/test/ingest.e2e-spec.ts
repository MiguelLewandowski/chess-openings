import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { ContentNotReviewedError, IngestStudy, ProgressAtRiskError, type ICoachService, type IEngineService } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'

// The shape lesson-author writes and Lichess exports back: a lesson of a Black repertoire
// followed by one of its cards (a chapter named "<lesson> | Crítica: ...", starting from a
// FEN, with the question before the first move).
const REVIEWED_STUDY = `[Event "Defesa Siciliana: Linha principal"]
[StudyName "Defesa Siciliana"]
[ChapterName "Linha principal"]
[Orientation "black"]

1. e4 {As brancas ocupam o centro.} 1... c5 {Contestamos d4 pelo flanco.} 2. Nf3 d6 *

[Event "Defesa Siciliana: Linha principal | Crítica: após 2.Cf3"]
[StudyName "Defesa Siciliana"]
[ChapterName "Linha principal | Crítica: após 2.Cf3"]
[Orientation "black"]
[SetUp "1"]
[FEN "rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2"]

{As brancas desenvolveram o cavalo. Como preparamos o desenvolvimento das nossas peças?} 2... d6 {Abre a diagonal do bispo de c8 e controla e5.} *
`

// Three lessons of a Black repertoire that part on White's second move: 2.Cf3 (twice, the
// second one going deeper) and 2.c3.
const BRANCHED_STUDY = ['Aberta: 1. e4 c5 2. Nf3 d6', 'Alapin: 1. e4 c5 2. c3 Nf6', 'Aberta com 3.d4: 1. e4 c5 2. Nf3 d6 3. d4 cxd4']
  .map((entry) => {
    const [title, moves] = entry.split(': ')
    return `[Event "${title}"]\n[StudyName "Defesa Siciliana"]\n[ChapterName "${title}"]\n[Orientation "black"]\n\n${moves} *\n`
  })
  .join('\n')

// No network in tests: no engine data and no coach (the comments are used as they are).
const engine: IEngineService = { getEvaluationsBatch: async () => ({}) }
const coach: ICoachService = { generateExplanationsBatch: async () => ({}) }

describe('Study ingestion (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let useCase: IngestStudy

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
    useCase = new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository))
  })

  beforeEach(() => resetDatabase(ctx.prisma))
  afterAll(() => app.close())

  async function studentToken(): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'student@example.com', password: 'securepass123', name: 'Student' })
    return res.body.token
  }

  it('refuses to erase progress on a re-import, and changes nothing', async () => {
    const opening = await useCase.execute(REVIEWED_STUDY, { useAuthorComments: true })
    await studentToken()
    const user = await ctx.prisma.user.findFirstOrThrow({ where: { email: 'student@example.com' } })
    const exercise = await ctx.prisma.exercise.findFirstOrThrow({ where: { type: 'PRACTICE' } })
    await ctx.prisma.userProgress.create({ data: { userId: user.id, exerciseId: exercise.id } })

    const again = () => useCase.execute(REVIEWED_STUDY, { useAuthorComments: true })
    await expect(again()).rejects.toThrow(ProgressAtRiskError)
    expect(await ctx.prisma.userProgress.count({ where: { exerciseId: exercise.id } })).toBe(1)

    // Another opening's progress is not at stake.
    await useCase.execute(BRANCHED_STUDY, { useAuthorComments: true, openingName: 'Outra' })

    await useCase.execute(REVIEWED_STUDY, { useAuthorComments: true, eraseProgress: 1 })
    expect(await ctx.prisma.userProgress.count()).toBe(0)
    expect(await ctx.prisma.lesson.count({ where: { openingId: opening.id } })).toBe(1)
  })

  it('imports a reviewed Black repertoire with its card, served by the lesson endpoint', async () => {
    const opening = await useCase.execute(REVIEWED_STUDY, { useAuthorComments: true })
    expect(opening.name).toBe('Defesa Siciliana')

    const lesson = await ctx.prisma.lesson.findFirstOrThrow({ where: { openingId: opening.id } })
    const res = await request(app.getHttpServer())
      .get(`/api/lessons/${lesson.id}`)
      .set('Authorization', `Bearer ${await studentToken()}`)

    expect(res.status).toBe(200)
    expect(res.body.title).toBe('Linha principal')
    const [theory, practice, card] = res.body.exercises
    expect([theory.type, practice.type, card.type]).toEqual(['THEORY', 'PRACTICE', 'PRACTICE'])
    expect([theory.cardKind, practice.cardKind, card.cardKind]).toEqual([null, null, 'CRITICAL'])

    // Black repertoire: 1.e4 is the opponent's move, 1...c5 the student's.
    const e4 = theory.moves.find((m: { san: string }) => m.san === 'e4')
    const c5 = theory.moves.find((m: { san: string }) => m.san === 'c5')
    expect(e4.isOpponentResponse).toBe(true)
    expect(c5.isOpponentResponse).toBe(false)
    expect(c5.coachInsights.comment).toBe('Contestamos d4 pelo flanco.')

    expect(card.title).toBe('Crítica: após 2.Cf3')
    expect(card.description).toBe('As brancas desenvolveram o cavalo. Como preparamos o desenvolvimento das nossas peças?')
    expect(card.initialFen).toContain('2p5/4P3/5N2')
    expect(card.moves[0]).toMatchObject({ san: 'd6', isOpponentResponse: false })
    expect(card.moves[0].coachInsights.comment).toBe('Abre a diagonal do bispo de c8 e controla e5.')
    // The main practice keeps its comments hidden.
    expect(practice.moves.every((m: { coachInsights: unknown }) => m.coachInsights === null)).toBe(true)
  })

  it('stores the course language from the [Language] header and serves it in the catalog and the lesson', async () => {
    const english = `[Event "Caro-Kann Defence: Main line"]
[StudyName "Caro-Kann Defence"]
[ChapterName "Main line"]
[Orientation "black"]
[Language "en"]

1. e4 {White takes the centre.} 1... c6 {We prepare ...d5.} 2. d4 d5 *
`
    const opening = await useCase.execute(english, { useAuthorComments: true })
    await useCase.execute(REVIEWED_STUDY, { useAuthorComments: true })

    const catalog = await request(app.getHttpServer()).get('/api/openings')
    expect(catalog.body.map((o: { name: string; language: string }) => [o.name, o.language])).toEqual([
      ['Caro-Kann Defence', 'en'],
      ['Defesa Siciliana', 'pt'],
    ])

    const lesson = await ctx.prisma.lesson.findFirstOrThrow({ where: { openingId: opening.id } })
    const res = await request(app.getHttpServer())
      .get(`/api/lessons/${lesson.id}`)
      .set('Authorization', `Bearer ${await studentToken()}`)
    expect(res.body.opening.language).toBe('en')
  })

  it('serves the stored engine evaluation of each move, and null where there was none', async () => {
    // Only the position after 1.e4 has an evaluation.
    const evaluating: IEngineService = {
      getEvaluationsBatch: async (fens) =>
        Object.fromEntries(
          fens.filter((fen) => fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/')).map((fen) => [fen, { cp: 31, mate: null, complexity: 'BAIXA' as const }]),
        ),
    }
    const opening = await new IngestStudy(new PgnParserService(), evaluating, coach, app.get(PrismaContentRepository))
      .execute(REVIEWED_STUDY, { useAuthorComments: true })

    const lesson = await ctx.prisma.lesson.findFirstOrThrow({ where: { openingId: opening.id } })
    const res = await request(app.getHttpServer())
      .get(`/api/lessons/${lesson.id}`)
      .set('Authorization', `Bearer ${await studentToken()}`)

    const theory = res.body.exercises[0]
    expect(theory.moves.find((m: { san: string }) => m.san === 'e4').absoluteCp).toBe(31)
    expect(theory.moves.find((m: { san: string }) => m.san === 'c5').absoluteCp).toBeNull()
  })

  it('replaces the lessons when the same opening is imported again', async () => {
    const first = await useCase.execute(REVIEWED_STUDY, { useAuthorComments: true })
    const second = await useCase.execute(REVIEWED_STUDY, { useAuthorComments: true })

    expect(second.id).toBe(first.id)
    expect(await ctx.prisma.lesson.count({ where: { openingId: first.id } })).toBe(1)
    expect(await ctx.prisma.exercise.count()).toBe(3)
  })

  it('imports each path of a family as a sister opening, and a re-import replaces only that path', async () => {
    const tactical = await useCase.execute(REVIEWED_STUDY, { useAuthorComments: true, family: 'Defesa Siciliana', style: 'TACTICAL' })
    const positional = await useCase.execute(REVIEWED_STUDY, { useAuthorComments: true, family: 'Defesa Siciliana', style: 'POSITIONAL' })

    expect(tactical.name).toBe('Defesa Siciliana — Tático')
    expect(positional.id).not.toBe(tactical.id)
    const saved = await ctx.prisma.opening.findUniqueOrThrow({ where: { id: tactical.id } })
    expect(saved).toMatchObject({ slug: 'defesa-siciliana-tatico', family: 'defesa-siciliana', style: 'TACTICAL' })

    const positionalLesson = await ctx.prisma.lesson.findFirstOrThrow({ where: { openingId: positional.id } })
    const again = await useCase.execute(REVIEWED_STUDY, { useAuthorComments: true, family: 'Defesa Siciliana', style: 'TACTICAL' })

    expect(again.id).toBe(tactical.id)
    expect(await ctx.prisma.lesson.count({ where: { openingId: tactical.id } })).toBe(1)
    // The other path keeps the very same lesson (and with it the students' progress).
    expect(await ctx.prisma.lesson.findFirstOrThrow({ where: { openingId: positional.id } })).toEqual(positionalLesson)
  })

  it('serves family and style on the opening (null for an opening without paths)', async () => {
    await useCase.execute(REVIEWED_STUDY, { useAuthorComments: true })
    const res = await request(app.getHttpServer()).get('/api/openings/defesa-siciliana')

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ slug: 'defesa-siciliana', family: null, style: null })
  })

  it('stores the branch of each lesson: the opponent move that leaves the common trunk', async () => {
    const opening = await useCase.execute(BRANCHED_STUDY, { useAuthorComments: true })
    const lessons = await ctx.prisma.lesson.findMany({ where: { openingId: opening.id }, orderBy: { order: 'asc' } })
    expect(lessons.map((l) => [l.title, l.branch])).toEqual([
      ['Aberta', '2.Cf3'],
      ['Alapin', '2.c3'],
      ['Aberta com 3.d4', '2.Cf3'],
    ])
  })

  it('refuses a study that still has [REVISAR] markers and writes nothing', async () => {
    const unreviewed = REVIEWED_STUDY.replace('{Contestamos d4 pelo flanco.}', '{[REVISAR: casa errada] Contestamos d4.}')

    await expect(useCase.execute(unreviewed, { useAuthorComments: true })).rejects.toBeInstanceOf(ContentNotReviewedError)
    expect(await ctx.prisma.opening.count()).toBe(0)
  })
})
