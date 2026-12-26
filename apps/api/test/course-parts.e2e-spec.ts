import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import {
  IngestStudy,
  LESSON_PARTS,
  StudyFileError,
  isPlayedOnce,
  type GameHistory,
  type IContentRepository,
  type IGameHistorySource,
  type IngestStudyData,
  type LessonDetail,
  type LessonPart,
  type OpeningDetail,
  type OpeningDiagnosis,
  type UserProfile,
  type PlayedGame,
} from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { writeCoursePgn } from '../src/infrastructure/course-pgn'
import { LINE_LESSON } from '../src/infrastructure/line-lesson.query'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { ChessComGamesSource } from '../src/infrastructure/services/chesscom-games.source'
import { LichessGamesSource } from '../src/infrastructure/services/lichess-games.source'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { PrismaGameBookRepository } from '../src/infrastructure/repositories/prisma-game-book.repository'
import { PrismaStudyReminderRepository } from '../src/infrastructure/repositories/prisma-study-reminder.repository'
import { applyInPlaceUpdate, isEmptyPlan, loadStoredOpening, planInPlaceUpdate } from '../src/infrastructure/repositories/content-in-place'

// One lesson of each part around three lines.
const COMPLETE = readFileSync(resolve(__dirname, 'fixtures/curso-completo.pgn'), 'utf8').replace(/\r\n/g, '\n')
const LINES = ['O gambito', 'Quando as pretas atacam e4', 'Quando as pretas defendem com d6']
const SLUG = 'curso-de-exemplo'

const games = COMPLETE.trimEnd().split(/\n\n(?=\[Event )/)
// The same course as it was before it had parts: the lines alone, under the same keys.
const ONLY_LINES = `${games.filter((game) => LINES.some((title) => game.startsWith(`[Event "${title}`))).join('\n\n')}\n`

const parser = new PgnParserService()
const engine = { getEvaluationsBatch: async () => ({}) }
const coach = { generateExplanationsBatch: async () => ({}) }

async function parse(pgn: string): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = { countProgress: async () => 0, upsertStudy: async (data) => (captured.push(data), { id: 'x', name: data.openingName }) }
  await new IngestStudy(parser, engine, coach, repo).execute(pgn, { useAuthorComments: true })
  return captured[0]
}

// Leaving the course, in every game, where a line and the model game play the same move: only the line may be the answer.
const lost = (moves: string): PlayedGame[] =>
  Array.from({ length: 20 }, (_, i) => ({
    id: `g${i}`,
    url: `https://lichess.org/g${i}`,
    playedAt: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
    speed: 'blitz',
    playerColor: 'white',
    playerRating: 1500,
    opponentRating: 1500,
    result: 'loss',
    opening: { family: 'Philidor Defense', name: 'Philidor Defense', eco: 'C41' },
    moves: moves.split(' '),
    evalCpAfterOpening: null,
  }))
const source: IGameHistorySource = { recentGames: async (): Promise<GameHistory> => ({ games: lost('e4 e5 Nf3 d6 Bc4 Be7 O-O Nf6'), complete: true }) }

interface DueReview {
  nextReview: string
  exercise: { id: string; lesson: { id: string } }
}
// The number of a lesson is the one thing that may change in a course that grows.
const withoutNumber = <T extends { order: number }>(pawns: T[]) => pawns.map((pawn) => ({ ...pawn, order: 0 }))
const whenDue = (due: DueReview[]) => due.map(({ nextReview, exercise }) => [exercise.id, exercise.lesson.id, nextReview])

describe('a course in parts (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string
  let userId: string

  beforeAll(async () => {
    ctx = await createTestApp((builder) => builder.overrideProvider(LichessGamesSource).useValue(source).overrideProvider(ChessComGamesSource).useValue(source))
    app = ctx.app
  })
  afterAll(() => app.close())

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    const { body } = await http().post('/api/auth/register').send({ email: 'aluno@example.com', password: 'securepass123', name: 'Aluno' })
    token = body.token
    userId = body.user.id
    await ctx.prisma.user.update({ where: { id: userId }, data: { studyReminders: true } })
  })

  const http = () => request(app.getHttpServer())
  const get = async <T>(path: string): Promise<T> => (await http().get(`/api/${path}`).set('Authorization', `Bearer ${token}`).expect(200)).body
  const play = async (exerciseId: string, mistakes = 0) =>
    (await http().post(`/api/progress/${exerciseId}`).set('Authorization', `Bearer ${token}`).send({ attemptId: randomUUID(), mistakes, pieceHints: 0, revealedMoves: 0 }).expect(201)).body
  const ingest = (pgn: string) => new IngestStudy(parser, engine, coach, app.get(PrismaContentRepository)).execute(pgn, { useAuthorComments: true })
  const stored = async () => (await loadStoredOpening(ctx.prisma, SLUG))!
  const course = () => get<OpeningDetail>(`openings/${SLUG}`)

  async function playEverything() {
    for (const lesson of (await stored()).lessons) {
      for (const { id, type } of lesson.exercises) if (type === 'PRACTICE') await play(id, 1)
    }
    await ctx.prisma.userProgress.updateMany({ where: { userId }, data: { nextReview: new Date(Date.now() - 1000) } })
  }

  it('keeps the part of each lesson, and only the lines make branches', async () => {
    await ingest(COMPLETE)
    const { lessons } = await stored()
    expect(lessons.map((l) => [l.title, l.part])).toEqual([
      ['O que é uma abertura', 'START'],
      ...LINES.map((title) => [title, 'LINES']),
      ['O mate do corredor', 'MIDDLEGAME'],
      ['O peão que vira dama', 'ENDGAMES'],
      ['Uma partida inteira', 'GAMES'],
    ])
    expect(lessons.map((l) => l.branch !== null)).toEqual([false, true, true, true, false, false, false])
    expect((await course()).track.branches.map((b) => b.part)).toEqual(['START', 'LINES', 'LINES', 'MIDDLEGAME', 'ENDGAMES', 'GAMES'])
  })

  it('gives the same file back, with and without parts', async () => {
    await ingest(COMPLETE)
    expect(writeCoursePgn(await stored())).toBe(COMPLETE)
    expect(isEmptyPlan(planInPlaceUpdate(await stored(), await parse(COMPLETE)))).toBe(true)
    await ingest(ONLY_LINES)
    expect(writeCoursePgn(await stored())).toBe(ONLY_LINES)
    expect(ONLY_LINES).not.toContain('[Part')
  })

  it('refuses a part that does not exist, and says where', async () => {
    const problems = await parse(COMPLETE.replace('"endgames"', '"ending"')).catch((error: unknown) => (error instanceof StudyFileError ? error.problems : []))
    expect(problems).toEqual([expect.stringMatching(/O peão que vira dama.*\[Part "ending"\] não existe/)])
  })

  it('says what to play after a line, and keeps it when a new file does not say', async () => {
    await ingest(COMPLETE)
    const nexts = async () => Promise.all((await stored()).lessons.map(async ({ id }) => (await get<LessonDetail>(`lessons/${id}`)).next))
    const plan = {
      sentence: 'O centro abriu, e o rei preto ainda está no meio',
      steps: [
        { san: 'O-O', from: 'e1', to: 'g1', why: 'o rei sai do centro' },
        { san: 'Qb3', from: 'd1', to: 'b3', why: 'a dama mira f7' },
      ],
      reply: 'Bb6',
      otherwise: 'Se o bispo preto não tomar em b4, jogue c3 e d4.',
    }
    expect(await nexts()).toEqual([null, plan, null, null, null, null, null])

    const tag = /(\[Next\w* "[^"]*"\]\n)+/
    const planned = async (pgn: string) => planInPlaceUpdate(await stored(), await parse(pgn))
    expect(isEmptyPlan(await planned(COMPLETE.replace(tag, '')))).toBe(true)

    const shorter = COMPLETE.replace(' | Qb3: a dama mira f7', '')
    await applyInPlaceUpdate(ctx.prisma, await planned(shorter), { pgn: shorter, current: writeCoursePgn(await stored()) })
    expect((await nexts())[1]).toEqual({ ...plan, steps: plan.steps.slice(0, 1) })
    expect(writeCoursePgn(await stored())).toBe(shorter)

    const none = COMPLETE.replace(tag, '[Next ""]\n')
    await applyInPlaceUpdate(ctx.prisma, await planned(none), { pgn: none, current: writeCoursePgn(await stored()) })
    expect((await nexts())[1]).toBeNull()
    expect(writeCoursePgn(await stored())).toBe(COMPLETE.replace(tag, ''))
  })

  it('refuses a next move that cannot be played, and one outside the lines', async () => {
    const problems = async (pgn: string) => parse(pgn).then(() => [], (error: unknown) => (error instanceof StudyFileError ? error.problems : [String(error)]))
    expect(await problems(COMPLETE.replace('Qb3: a dama', 'Qg4: a dama'))).toEqual([expect.stringMatching(/O gambito.*\[Next\] Qg4 não é um lance possível/)])
    expect(await problems(COMPLETE.replace('[NextReply "Bb6"]', '[NextReply "Bb3"]'))).toEqual([expect.stringMatching(/O gambito.*\[NextReply\] Bb3 não é uma resposta possível/)])
    expect(await problems(COMPLETE.replace(/\[NextElse.*\]\n/, ''))).toEqual([expect.stringMatching(/O gambito.*\[Next\] precisa de \[NextElse\]/)])
    expect(await problems(COMPLETE.replace('[Part "start"]\n', '[Part "start"]\n[Next "O rei saiu | d3: abre o bispo"]\n[NextElse "Jogue d3."]\n'))).toEqual([expect.stringMatching(/O que é uma abertura.*\[Next\] só vale na demonstração de uma linha/)])
  })

  // A check hides every other move of the student, and a mate leaves none: neither may refuse a good file.
  it.each([
    ['a check', '1. e4 e5 2. Bc4 Nc6 3. Bxf7+ {Xeque.} *', '[Next "O rei preto não roca mais | Nf3: ataca e5 | O-O: o rei sai do centro"]\n[NextReply "Kxf7"]\n[NextElse "Jogue d3 e roque."]', { reply: 'Kxf7', steps: [{ san: 'Nf3', from: 'g1', to: 'f3', why: 'ataca e5' }, { san: 'O-O', from: 'e1', to: 'g1', why: 'o rei sai do centro' }] }],
    ['a mate', '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# {Mate.} *', '[Next "Mate em f7"]\n[NextElse "Se ...g6 vier antes, volte com Df3."]', { reply: null, steps: [], otherwise: 'Se ...g6 vier antes, volte com Df3.' }],
    ['a mate and nothing else', '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# {Mate.} *', '[Next "Mate em f7"]', { reply: null, steps: [], otherwise: null }],
  ])('reads the plan of a line that ends in %s', async (_, moves, tags, expected) => {
    const file = `[Event "Uma linha"]\n[StudyName "Curso de exemplo"]\n[ChapterName "Uma linha"]\n[Orientation "white"]\n${tags}\n[Result "*"]\n\n${moves}\n`
    expect((await parse(file)).lessons.map(({ next }) => next)).toEqual([expect.objectContaining(expected)])
  })

  it('brings back only the lines: review, notebook, reminder, game book, bots, diagnosis', async () => {
    await ingest(COMPLETE)
    await playEverything()
    const ids = new Map((await stored()).lessons.map((l) => [l.id, l.title]))
    const titles = (lessonIds: string[]) => [...new Set(lessonIds.map((id) => ids.get(id)))]

    const due = await get<DueReview[]>('progress/reviews/due')
    expect(titles(due.map(({ exercise }) => exercise.lesson.id)).sort()).toEqual([...LINES].sort())
    expect((await course()).notebook!.pawns.map((pawn) => pawn.title)).toEqual(LINES)
    const [candidate] = await app.get(PrismaStudyReminderRepository).findCandidates(new Date())
    expect(candidate.dueCount).toBe(due.length)
    expect((await app.get(PrismaGameBookRepository).findLessons(userId, 'white')).map((lesson) => lesson.order).sort()).toEqual([2, 3, 4])
    const starts = await get<{ starts: { lessonTitle: string }[] }[]>('sparring/starts')
    expect(starts.flatMap((c) => c.starts.map((start) => start.lessonTitle)).sort()).toEqual([...LINES].sort())
    const diagnosis = await get<OpeningDiagnosis>('diagnosis?platform=lichess&username=aluno')
    expect(diagnosis.weaknesses[0].course?.deviation?.lesson).toMatchObject({ title: 'Quando as pretas defendem com d6', number: 4 })
  })

  it('leaves someone who only played the other parts with nothing to review', async () => {
    await ingest(COMPLETE)
    for (const lesson of (await stored()).lessons.filter((l) => l.part !== 'LINES')) {
      const done = await play(lesson.exercises.find((e) => e.type === 'PRACTICE' && !e.cardKind)!.id)
      expect([done.pawn, done.nextReview]).toEqual([null, null])
    }
    await ctx.prisma.userProgress.updateMany({ where: { userId }, data: { nextReview: new Date(Date.now() - 1000) } })
    expect(await get('progress/reviews/due')).toEqual([])
    expect(await app.get(PrismaStudyReminderRepository).findCandidates(new Date())).toEqual([])
    expect(await app.get(PrismaGameBookRepository).findLessons(userId, 'white')).toEqual([])
    const { track } = await course()
    expect(track.branches.filter((b) => b.part !== 'LINES').flatMap((b) => b.lessons.map((l) => l.state))).toEqual(['DONE', 'DONE', 'DONE', 'DONE'])
  })

  it('starts the lines whole for who came through the other parts, and never calls them known', async () => {
    await ingest(COMPLETE)
    const { lessons } = await stored()
    await play(lessons[0].exercises.find((e) => e.type === 'PRACTICE')!.id)
    const known = async (index: number) => {
      const { knownMoves, paths, part } = await get<LessonDetail>(`lessons/${lessons[index].id}`)
      return { knownMoves, paths: paths !== null, part }
    }
    // The first line of the course and a line that repeats what an opening is.
    expect(await known(1)).toEqual({ knownMoves: 0, paths: true, part: 'LINES' })
    expect(await known(2)).toEqual({ knownMoves: 0, paths: true, part: 'LINES' })
    await play(lessons[1].exercises.find((e) => e.type === 'PRACTICE' && !e.cardKind)!.id)
    expect((await known(2)).knownMoves).toBeGreaterThan(0)
    expect(await known(6)).toEqual({ knownMoves: 0, paths: false, part: 'GAMES' })
  })

  it('has one rule in the domain and in the database', async () => {
    const cases = [true, false].flatMap((isTutorial) => LESSON_PARTS.map((part) => ({ isTutorial, part })))
    for (const { isTutorial, part } of cases) {
      const name = `${isTutorial}-${part}`
      await ctx.prisma.opening.create({ data: { name, slug: name, isTutorial, styleTags: [], lessons: { create: { title: name, order: 1, part } } } })
    }
    const lines = await ctx.prisma.lesson.findMany({ where: LINE_LESSON, select: { title: true } })
    expect(lines.map((l) => l.title)).toEqual(cases.filter((one) => !isPlayedOnce(one)).map(({ isTutorial, part }) => `${isTutorial}-${part}`))
  })

  // What happens to a published course when the other parts arrive around its lines.
  it('receives the other parts without touching what the student has', async () => {
    await ingest(ONLY_LINES)
    const before = await stored()
    const lines = before.lessons.map((l) => l.exercises.find((e) => e.type === 'PRACTICE' && !e.cardKind)!.id)
    for (const id of [...lines, before.lessons[0].exercises.find((e) => e.cardKind)!.id]) await play(id)
    await ctx.prisma.userProgress.update({ where: { userId_exerciseId: { userId, exerciseId: lines[0] } }, data: { rank: 7, interval: 16, repetitions: 3, nextReview: new Date(Date.now() + 5 * 86_400_000) } })
    // A game that left the book on the second line.
    await app.get(PrismaGameBookRepository).bringBack(userId, { exerciseId: lines[1], nextReview: new Date(Date.now() - 1000) }, new Date())
    const rows = () => ctx.prisma.userProgress.findMany({ where: { userId }, orderBy: { id: 'asc' } })
    const progress = await rows()
    const pawns = withoutNumber((await course()).notebook!.pawns)
    const due = await get<DueReview[]>('progress/reviews/due')

    const plan = planInPlaceUpdate(before, await parse(COMPLETE))
    expect(plan.newLessons.map((l) => l.part)).toEqual(['START', 'MIDDLEGAME', 'ENDGAMES', 'GAMES'])
    expect(plan.exercises).toEqual([])
    await applyInPlaceUpdate(ctx.prisma, plan, { pgn: COMPLETE, current: writeCoursePgn(before) })

    const after = await stored()
    expect(writeCoursePgn(after)).toBe(COMPLETE)
    expect(after.lessons.filter((l) => l.part === 'LINES').map((l) => l.id)).toEqual(before.lessons.map((l) => l.id))
    expect(await rows()).toEqual(progress)
    const now = await course()
    expect(withoutNumber(now.notebook!.pawns)).toEqual(pawns)
    expect(whenDue(await get('progress/reviews/due'))).toEqual(whenDue(due))
    expect(due.map(({ exercise }) => exercise.id)).toEqual([lines[1]])
    // They are past what an opening is: what comes next is after the lines, not lesson 1.
    const suggested = now.lessons.find((l) => l.id === now.track.nextLessonId)
    expect(suggested?.part satisfies LessonPart | undefined).toBe('MIDDLEGAME')
    // Nor does it count against them: three lines done, and three lessons ahead.
    const { openings, continueLesson } = await get<UserProfile>('progress/profile')
    expect(openings[0]).toMatchObject({ completedLessons: 3, totalLessons: 6 })
    expect(continueLesson).toMatchObject({ lessonTitle: 'O mate do corredor', lessonOrder: 5 })
  })
})
