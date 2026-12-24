import type { INestApplication } from '@nestjs/common'
import { IngestStudy, type IContentRepository, type ICoachService, type IEngineService, type IngestStudyData } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import {
  StructureMismatchError,
  applyInPlaceUpdate,
  applyTextUpdate,
  loadStoredOpening,
  planInPlaceUpdate,
  planTextUpdate,
} from '../src/infrastructure/repositories/content-in-place'

// A two-lesson tutorial; the revision moves the black king in the rook practice (FEN, reply
// and a check on the last variation) and rewrites one comment of the pawn theory, the shape
// of the fix to "Primeiros passos". The king lesson stays the same.
const chapter = (title: string, fen: string, moves: string) =>
  `[Event "Tutorial: ${title}"]\n[StudyName "Tutorial"]\n[ChapterName "${title}"]\n[Orientation "white"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n${moves} *\n`

const OLD = [
  chapter('O peão', '7k/8/3p4/8/8/8/4P3/4K3 w - - 0 1', '1. e4 {Duas casas.} Kg7 2. e5 {Uma casa.}'),
  chapter('O rei', '7k/8/8/8/8/8/8/4K3 w - - 0 1', '1. Ke2 {Uma casa.}'),
  chapter('O rei | Prática: ande', '7k/8/8/8/8/8/8/4K3 w - - 0 1', '{Ande com o rei.} 1. Kd2 {Isso!} (1. Kf2 {Isso!})'),
  chapter('A torre', '6k1/8/8/8/8/8/8/R3K3 w - - 0 1', '1. Ra7 {A torre sobe.}'),
  chapter('A torre | Prática: capture', '6k1/p7/8/8/8/8/8/R3K3 w - - 0 1', '{Capture.} 1. Rxa7 {Isso!} 1... Kf8 {Para o lado.} 2. Rb7 {Isso!} (2. Rf7+ {Isso!})'),
].join('\n')

const NEW_CHAPTERS = [
  chapter('O peão', '7k/8/3p4/8/5P2/8/4P3/4K3 w - - 0 1', '1. e4 {Duas casas.} Kg7 2. e5 {Uma casa. O peão de f4 o protege.}'),
  chapter('O rei', '7k/8/8/8/8/8/8/4K3 w - - 0 1', '1. Ke2 {Uma casa.}'),
  chapter('O rei | Prática: ande', '7k/8/8/8/8/8/8/4K3 w - - 0 1', '{Ande com o rei.} 1. Kd2 {Isso!} (1. Kf2 {Isso!})'),
  chapter('A torre', '6k1/8/8/8/8/8/8/R3K3 w - - 0 1', '1. Ra7 {A torre sobe.}'),
  chapter('A torre | Prática: capture', '8/p7/8/7k/8/8/8/R3K3 w - - 0 1', '{Capture.} 1. Rxa7 {Isso!} 1... Kh4 {Para o lado.} 2. Rb7 {Isso!} (2. Rh7+ {Isso!})'),
]
const NEW = NEW_CHAPTERS.join('\n')

const engine: IEngineService = { getEvaluationsBatch: async () => ({}) }
const coach: ICoachService = { generateExplanationsBatch: async () => ({}) }
const options = { useAuthorComments: true, tutorial: true }

async function parse(pgn: string): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = { countProgress: async () => 0, upsertStudy: async (data) => (captured.push(data), { id: 'x', name: data.openingName }) }
  await new IngestStudy(new PgnParserService(), engine, coach, repo).execute(pgn, options)
  return captured[0]
}

describe('Course update in place (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })
  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    await new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository)).execute(OLD, options)
  })
  afterAll(() => app.close())

  async function stored() {
    const opening = await loadStoredOpening(ctx.prisma, 'tutorial')
    if (!opening) throw new Error('tutorial not imported')
    return opening
  }

  async function studentWithProgressOnEveryExercise(): Promise<string[]> {
    const user = await ctx.prisma.user.create({ data: { email: 'aluno@example.com', name: 'Aluno' } })
    const exercises = await ctx.prisma.exercise.findMany({ select: { id: true }, orderBy: { id: 'asc' } })
    await ctx.prisma.userProgress.createMany({ data: exercises.map((e) => ({ userId: user.id, exerciseId: e.id, repetitions: 2, interval: 6 })) })
    return exercises.map((e) => e.id)
  }

  it('rewrites only the exercises that changed and keeps the progress on them', async () => {
    const exerciseIds = await studentWithProgressOnEveryExercise()
    const before = await stored()

    const plan = planInPlaceUpdate(before, await parse(NEW))
    // Pawn theory and its default practice (same chapter) and the rook task practice.
    expect(plan.exercises.map((c) => c.label)).toEqual([
      'O peão › O peão - Theory',
      'O peão › O peão - Practice',
      'A torre › A torre - Practice',
    ])
    expect(plan.unchanged).toBe(3)
    const rook = plan.exercises[2]
    expect(rook.before.initialFen).toBe('6k1/p7/8/8/8/8/8/R3K3 w - - 0 1')
    expect(rook.after.initialFen).toBe('8/p7/8/7k/8/8/8/R3K3 w - - 0 1')
    expect(rook.after.mainLine).toEqual(['Rxa7', 'Kh4', 'Rb7'])
    expect(plan.exercises[0].comments).toEqual([{ at: 'e4 Kg7 e5', before: 'Uma casa.', after: 'Uma casa. O peão de f4 o protege.' }])

    const untouched = before.lessons[1].exercises.map((e) => e.moves.map((m) => m.id))
    await applyInPlaceUpdate(ctx.prisma, plan)

    const after = await stored()
    expect(after.lessons.map((l) => l.id)).toEqual(before.lessons.map((l) => l.id))
    expect(after.lessons.flatMap((l) => l.exercises.map((e) => e.id))).toEqual(exerciseIds)
    const progress = await ctx.prisma.userProgress.findMany({ select: { exerciseId: true, repetitions: true }, orderBy: { exerciseId: 'asc' } })
    expect(progress.map((p) => p.exerciseId)).toEqual(exerciseIds)
    expect(progress.every((p) => p.repetitions === 2)).toBe(true)

    const rookPractice = after.lessons[2].exercises[1]
    expect(rookPractice.initialFen).toBe('8/p7/8/7k/8/8/8/R3K3 w - - 0 1')
    // Main line first among siblings, as the lesson endpoint reads it (children by id).
    const rb7 = rookPractice.moves.filter((m) => m.san === 'Rb7' || m.san === 'Rh7+')
    expect(rb7.map((m) => m.san)).toEqual(['Rb7', 'Rh7+'])
    expect(rookPractice.moves.find((m) => m.san === 'Kh4')?.coachInsights).toEqual({ comment: 'Para o lado.', theme: 'Autor' })
    // Lessons that did not change keep even their move ids.
    expect(after.lessons[1].exercises.map((e) => e.moves.map((m) => m.id))).toEqual(untouched)
  })

  it('finds nothing to do the second time', async () => {
    const next = await parse(NEW)
    await applyInPlaceUpdate(ctx.prisma, planInPlaceUpdate(await stored(), next))

    const again = planInPlaceUpdate(await stored(), next)
    expect(again.exercises).toEqual([])
    expect(again.branches).toEqual([])
    expect(again.unchanged).toBe(6)
  })

  it('finds nothing to do when the PGN is the one already imported', async () => {
    const plan = planInPlaceUpdate(await stored(), await parse(OLD))
    expect(plan.exercises).toEqual([])
  })

  it('refuses a study whose lessons no longer pair up, without writing anything', async () => {
    const current = await stored()
    const swapped = await parse([NEW_CHAPTERS[1], NEW_CHAPTERS[2], NEW_CHAPTERS[0], NEW_CHAPTERS[3], NEW_CHAPTERS[4]].join('\n'))
    expect(() => planInPlaceUpdate(current, swapped)).toThrow(StructureMismatchError)

    const extraCard = await parse(`${NEW}\n${chapter('O rei | Crítica: e agora?', '7k/8/8/8/8/8/8/4K3 w - - 0 1', '{E agora?} 1. Kd1 {Isso.}')}`)
    let problems: string[] = []
    try {
      planInPlaceUpdate(current, extraCard)
    } catch (error) {
      if (error instanceof StructureMismatchError) problems = error.problems
    }
    expect(problems).toEqual(['"O rei": 2 exercício(s) no banco, 3 no PGN'])
  })
  describe('text only (--texto)', () => {
    // Same moves as OLD; one comment reworded, one arrow added and a card-less exercise's
    // comment removed.
    const TEXT = OLD.replace('{Uma casa.}', '{Uma casa por vez.}')
      .replace('1... Kf8 {Para o lado.}', '1... Kf8 {Para o lado. [%cal Ga7h7]}')
      .replace('1. Ra7 {A torre sobe.}', '1. Ra7')

    it('updates the words of the moves that changed and keeps every Move row', async () => {
      const progressIds = await studentWithProgressOnEveryExercise()
      const before = await stored()
      const moveIds = (o: typeof before) => o.lessons.flatMap((l) => l.exercises.flatMap((e) => e.moves.map((m) => `${m.id}:${m.san}`)))

      const plan = planTextUpdate(before, await parse(TEXT))
      expect(plan.exercises).toEqual([])
      expect(plan.moves.map((m) => `${m.label} › ${m.at}`)).toEqual([
        'O peão › O peão - Theory › e4 Kg7 e5',
        'A torre › A torre - Theory › Ra7',
        'A torre › A torre - Practice › Rxa7 Kf8',
      ])
      expect(plan.moves[0].before.comment).toBe('Uma casa.')
      expect(plan.moves[0].after.comment).toBe('Uma casa por vez.')
      expect(plan.moves[1].after.comment).toBeNull()

      await applyTextUpdate(ctx.prisma, plan)

      const after = await stored()
      expect(moveIds(after)).toEqual(moveIds(before))
      expect(after.lessons.flatMap((l) => l.exercises.map((e) => e.id))).toEqual(progressIds)
      expect(await ctx.prisma.userProgress.count()).toBe(progressIds.length)
      const kf8 = after.lessons[2].exercises[1].moves.find((m) => m.san === 'Kf8')
      expect(kf8?.coachInsights).toEqual({ comment: 'Para o lado.', theme: 'Autor' })
      expect(kf8?.visualMarkers).toEqual({ arrows: ['Ga7h7'], circles: [] })
      expect(after.lessons[2].exercises[0].moves[0].coachInsights).toBeNull()

      const again = planTextUpdate(after, await parse(TEXT))
      expect(again.moves).toEqual([])
      expect(again.exercises).toEqual([])
    })

    it('refuses a revision that changes a move, without writing anything', async () => {
      const current = await stored()
      let problems: string[] = []
      try {
        planTextUpdate(current, await parse(NEW))
      } catch (error) {
        if (error instanceof StructureMismatchError) problems = error.problems
      }
      expect(problems).toEqual([
        'O peão › O peão - Theory: posição inicial mudou (7k/8/3p4/8/8/8/4P3/4K3 w - - 0 1 → 7k/8/3p4/8/5P2/8/4P3/4K3 w - - 0 1)',
        'O peão › O peão - Practice: posição inicial mudou (7k/8/3p4/8/8/8/4P3/4K3 w - - 0 1 → 7k/8/3p4/8/5P2/8/4P3/4K3 w - - 0 1)',
        'A torre › A torre - Practice: posição inicial mudou (6k1/p7/8/8/8/8/8/R3K3 w - - 0 1 → 8/p7/8/7k/8/8/8/R3K3 w - - 0 1)',
      ])

      const otherMove = await parse(OLD.replace('1. Ke2 {Uma casa.}', '1. Kd1 {Uma casa.}'))
      let moveProblems: string[] = []
      try {
        planTextUpdate(current, otherMove)
      } catch (error) {
        if (error instanceof StructureMismatchError) moveProblems = error.problems
      }
      expect(moveProblems).toEqual(['O rei › O rei - Theory: lances diferentes a partir de "Ke2" no banco / "Kd1" no PGN'])
    })
  })
})
