import type { INestApplication } from '@nestjs/common'
import { IngestStudy, lessonTrack, type IContentRepository, type IngestStudyData } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { writeCoursePgn } from '../src/infrastructure/course-pgn'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { StructureMismatchError, applyInPlaceUpdate, loadStoredOpening, planInPlaceUpdate } from '../src/infrastructure/repositories/content-in-place'

const AFTER_NC6 = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3'
const AFTER_NF6 = 'rnbqkb1r/pppp1ppp/5n2/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3'

const chapter = (title: string, moves: string, fen?: string) =>
  `[Event "${title}"]\n[StudyName "Curso"]\n[ChapterName "${title}"]\n[Orientation "white"]\n${fen ? `[SetUp "1"]\n[FEN "${fen}"]\n` : ''}\n${moves} *\n`

const LESSON_1 = chapter('Um', '1. e4 {Centro. [%cal Ge2e4]} e5 2. Bc4 {Mira f7. [%also Nf3:0.6] [%miss Qh5:0.1:1.2:Nc6/Qxf7+]} (2. Nf3 {Também.} Nc6 (2... Nf6) 3. Bb5) 2... Nc6 3. Nf3 {Desenvolve.}')
const LESSON_2 = chapter('Dois', '1. e4 e5 2. Bc4 Nf6 3. d3')
const CRITICAL_1 = chapter('Um | Crítica: após 2...Cc6', '{Qual é o lance?} 3. Nf3 {Isso.}', AFTER_NC6)
const CRITICAL_2 = chapter('Dois | Crítica: após 2...Cc6', '{E aqui?} 3. Nf3 {Isso.}', AFTER_NC6)
const CRITICAL_OTHER = chapter('Dois | Crítica: após 2...Cf6', '{E agora?} 3. d3 {Isso.}', AFTER_NF6)
const TRAP_1 = chapter('Um | Armadilha: 2...Cf6?', '{Puna.} 3. Nf3 {Isso.}', AFTER_NF6)
const TRAP_2 = chapter('Dois | Armadilha: 2...Cf6?', '{Puna.} 3. Nf3 {Isso.}', AFTER_NF6)

const ALL = [LESSON_1, CRITICAL_1, TRAP_1, LESSON_2, CRITICAL_2, CRITICAL_OTHER, TRAP_2].join('\n')

const engine = { getEvaluationsBatch: async () => ({}) }
const coach = { generateExplanationsBatch: async () => ({}) }

async function parse(pgn: string): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = { countProgress: async () => 0, upsertStudy: async (data) => (captured.push(data), { id: 'x', name: data.openingName }) }
  await new IngestStudy(new PgnParserService(), engine, coach, repo).execute(pgn, { useAuthorComments: true })
  return captured[0]
}

describe('Cards of a published course (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })
  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    await new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository)).execute(ALL, { useAuthorComments: true })
  })
  afterAll(() => app.close())

  async function stored() {
    const opening = await loadStoredOpening(ctx.prisma, 'curso')
    if (!opening) throw new Error('course not imported')
    return opening
  }
  const cardIds = async () => Object.fromEntries((await stored()).lessons.flatMap((l) => l.exercises.filter((e) => e.cardKind).map((e) => [`${l.title} ${e.title}`, e.id])))

  it('exports a course that imports back to the same content', async () => {
    const pgn = writeCoursePgn(await stored())
    expect(pgn).toContain('[%miss Qh5:0.1:1.2:Nc6/Qxf7+]')
    const plan = planInPlaceUpdate(await stored(), await parse(pgn))
    expect(plan.exercises).toEqual([])
    expect(plan.removals).toEqual([])
    expect(plan.unchanged).toBe(9)
  })

  it('opens the lessons of the quick start to everyone, and exports the mark', async () => {
    const quick = (title: string, moves: string) => chapter(title, moves).replace('[Orientation', '[Module "quick-start"]\n[Orientation')
    const pgn = [quick('A', '1. e4 e5 2. Bc4 Nf6 3. d3'), quick('B', '1. e4 e5 2. Bc4 Bc5 3. Nf3'), chapter('C', '1. e4 e5 2. Bc4 Bc5 3. Nf3 Nc6 4. c3')].join('\n')
    await new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository)).execute(pgn.replace(/"Curso"/g, '"Rápido"'), { useAuthorComments: true })
    const opening = await loadStoredOpening(ctx.prisma, 'rapido')
    expect(opening!.lessons.map((l) => l.quickStart)).toEqual([true, true, false])
    expect(lessonTrack(opening!.lessons, []).branches.flatMap((b) => b.lessons.map((l) => l.state))).toEqual(['OPEN', 'OPEN', 'LOCKED'])
    expect(writeCoursePgn(opening!).match(/\[Module "quick-start"\]/g)).toHaveLength(2)
  })

  it('removes repeated cards, keeping the review that comes back first and every practice', async () => {
    const ids = await cardIds()
    const [kept, copy] = [ids['Um Armadilha: 2...Cf6?'], ids['Dois Armadilha: 2...Cf6?']]
    const [ana, bia] = await Promise.all(['ana', 'bia'].map((name) => ctx.prisma.user.create({ data: { email: `${name}@example.com`, name } })))
    const row = (userId: string, exerciseId: string, day: number, repetitions: number) => ({ userId, exerciseId, nextReview: new Date(Date.UTC(2027, 0, day)), repetitions, interval: day })
    await ctx.prisma.userProgress.createMany({ data: [row(ana.id, kept, 20, 5), row(ana.id, copy, 3, 1), row(bia.id, copy, 9, 2)] })
    await ctx.prisma.practiceSubmission.createMany({
      data: [kept, copy, ids['Dois Crítica: após 2...Cf6']].map((exerciseId, i) => ({ userId: ana.id, attemptId: `a${i}`, exerciseId, quality: 5, xpEarned: 1 })),
    })

    const plan = planInPlaceUpdate(await stored(), await parse([LESSON_1, CRITICAL_1, TRAP_1, LESSON_2].join('\n')))
    expect(plan.removals.map((r) => [r.label, r.heir.label, r.samePosition])).toEqual([
      ['Dois › Crítica: após 2...Cc6', 'Um › Crítica: após 2...Cc6', true],
      ['Dois › Crítica: após 2...Cf6', 'Um › Crítica: após 2...Cc6', false],
      ['Dois › Armadilha: 2...Cf6?', 'Um › Armadilha: 2...Cf6?', true],
    ])
    expect(plan.exercises).toEqual([])
    await applyInPlaceUpdate(ctx.prisma, plan)

    const progress = await ctx.prisma.userProgress.findMany({ orderBy: { nextReview: 'asc' }, select: { userId: true, exerciseId: true, repetitions: true, interval: true } })
    expect(progress).toEqual([
      { userId: ana.id, exerciseId: kept, repetitions: 1, interval: 3 },
      { userId: bia.id, exerciseId: kept, repetitions: 2, interval: 9 },
    ])
    expect(await ctx.prisma.practiceSubmission.count()).toBe(3)
    expect(Object.keys(await cardIds())).toEqual(['Um Crítica: após 2...Cc6', 'Um Armadilha: 2...Cf6?'])
  })

  it('refuses to remove a Trap that no other card asks', async () => {
    const onlyLesson = await parse([LESSON_1, CRITICAL_1, LESSON_2, CRITICAL_2, CRITICAL_OTHER].join('\n'))
    const before = await stored()
    expect(() => planInPlaceUpdate(before, onlyLesson)).toThrow(StructureMismatchError)
  })
})
