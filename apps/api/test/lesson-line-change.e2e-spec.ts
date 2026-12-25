import { randomUUID } from 'node:crypto'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { IngestStudy, type IContentRepository, type IngestStudyData, type LessonDetail } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'
import { applyInPlaceUpdate, isEmptyPlan, loadStoredOpening, planInPlaceUpdate } from '../src/infrastructure/repositories/content-in-place'

const MEASURED = '{[%also -]}'
const chapter = (title: string, moves: string) =>
  `[Event "${title}"]\n[StudyName "Curso"]\n[ChapterName "${title}"]\n[LessonKey "${title.toLowerCase()}"]\n[Orientation "white"]\n\n${moves.replace(/@/g, MEASURED)} *\n`

const FIRST = '1. e4 @ e5 2. Nf3 @ Nc6 3. Bc4 @ Bc5 4. c3 @ Nf6 5. d3 @'
const SECOND = '1. e4 @ e5 2. Bc4 @ Nf6 3. d3 @ Nc6 4. Nf3 @ Bc5 5. c3 @'
// The line the second lesson had is now one of its deviations.
const SECOND_NEW = '1. e4 @ e5 2. Bc4 @ Bc5 {[%share 0.4]} (2... Nf6 {[%share 0.3]} 3. d3 @ Nc6 4. Nf3 @ Bc5 5. c3 @) 3. Qh5 @ Nc6 4. Qxf7# @'
const THIRD = '1. e4 @ e5 2. Bc4 @ Bc5 3. Qh5 @ Nc6 4. Qxf7# @'
const OLD = [chapter('Um', FIRST), chapter('Dois', SECOND), chapter('Tres', THIRD)].join('\n')
const NEW = [chapter('Um', FIRST), chapter('Dois', SECOND_NEW), chapter('Tres', THIRD)].join('\n')
const SHORTER = [chapter('Um', FIRST), chapter('Dois', '1. e4 @ e5 2. Bc4 @ Nf6 3. d3 @'), chapter('Tres', THIRD)].join('\n')

const engine = { getEvaluationsBatch: async () => ({}) }
const coach = { generateExplanationsBatch: async () => ({}) }
const options = { useAuthorComments: true }

async function parse(pgn: string): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = { countProgress: async () => 0, upsertStudy: async (data) => (captured.push(data), { id: 'x', name: data.openingName }) }
  await new IngestStudy(new PgnParserService(), engine, coach, repo).execute(pgn, options)
  return captured[0]
}

describe('Lesson whose line changed (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string
  let slug: string
  let lessons: { id: string; exercises: { id: string }[] }[]

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })
  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    await new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository)).execute(OLD, options)
    slug = (await ctx.prisma.opening.findFirstOrThrow({ select: { slug: true } })).slug
    lessons = await ctx.prisma.lesson.findMany({ orderBy: { order: 'asc' }, select: { id: true, exercises: { where: { type: 'PRACTICE' }, select: { id: true } } } })
    token = (await request(app.getHttpServer()).post('/api/auth/guest')).body.token
  })
  afterAll(() => app.close())

  const plan = async (pgn: string) => planInPlaceUpdate((await loadStoredOpening(ctx.prisma, slug))!, await parse(pgn))
  const update = async (pgn: string) => {
    const planned = await plan(pgn)
    await applyInPlaceUpdate(ctx.prisma, planned, { pgn, current: OLD })
    return planned
  }
  const practise = (lesson: number, path?: string[]) =>
    request(app.getHttpServer())
      .post(`/api/progress/${lessons[lesson].exercises[0].id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ mistakes: 0, pieceHints: 0, revealedMoves: 0, attemptId: randomUUID(), path })
      .expect(201)
  const open = async (lesson: number): Promise<LessonDetail> =>
    (await request(app.getHttpServer()).get(`/api/lessons/${lessons[lesson].id}`).set('Authorization', `Bearer ${token}`).expect(200)).body

  it('shows the new line again to whoever practised the old one, until they practise it', async () => {
    await practise(1, ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'Nc6', 'Nf3', 'Bc5', 'c3'])
    expect(await open(1)).toMatchObject({ changed: false, paths: { seen: 1, total: 1 } })

    expect((await update(NEW)).lineChanges).toEqual([{ lessonId: lessons[1].id, title: 'Dois' }])
    // The line of before is a deviation of today, and still counts as seen; the new one is what comes next.
    expect(await open(1)).toMatchObject({ changed: true, paths: { seen: 1, total: 2, next: ['e4', 'e5', 'Bc4', 'Bc5', 'Qh5', 'Nc6', 'Qxf7#'] } })

    await practise(1)
    expect(await open(1)).toMatchObject({ changed: false, paths: { seen: 2, total: 2 } })
  })

  it('brings the new line back tomorrow, and the pawn waits where the old one took it', async () => {
    await practise(1)
    await ctx.prisma.userProgress.updateMany({ where: { exerciseId: lessons[1].exercises[0].id }, data: { interval: 16, repetitions: 3, rank: 6, nextReview: new Date() } })
    await update(NEW)

    expect((await practise(1)).body).toMatchObject({ intervalDays: 1, pawn: { from: 6, to: 6, daysAway: null }, celebration: { earlyPractice: false } })
    // They have seen it now: played again on the same day, it is the extra training it always was.
    expect((await practise(1)).body).toMatchObject({ intervalDays: 1, celebration: { earlyPractice: true } })
  })

  it('says nothing to who never played it, nor of the lessons that kept their line', async () => {
    await practise(0)
    await update(NEW)
    expect((await open(0)).changed).toBe(false)
    expect((await open(1)).changed).toBe(false)
  })

  it('does not play by themselves the moves of a line that changed after it was practised', async () => {
    await practise(1)
    await update(NEW)
    // Lesson three starts like the new line of lesson two, which they have not seen.
    expect((await open(2)).knownMoves).toBe(0)
    await practise(1)
    expect((await open(2)).knownMoves).toBeGreaterThan(0)
  })

  it('leaves alone a line that only got shorter', async () => {
    await practise(1)
    expect((await update(SHORTER)).lineChanges).toEqual([])
    expect((await open(1)).changed).toBe(false)
  })

  it('marks a lesson that comes back to the course with another line', async () => {
    await practise(1)
    await update([chapter('Um', FIRST), chapter('Tres', THIRD)].join('\n'))
    expect((await update(NEW)).lineChanges).toEqual([{ lessonId: lessons[1].id, title: 'Dois' }])
    expect((await open(1)).changed).toBe(true)
  })

  it('has nothing to mark the second time', async () => {
    await update(NEW)
    const { lineChangedAt } = await ctx.prisma.lesson.findUniqueOrThrow({ where: { id: lessons[1].id } })
    const again = await plan(NEW)
    expect(isEmptyPlan(again)).toBe(true)
    await applyInPlaceUpdate(ctx.prisma, again, { pgn: NEW, current: NEW })
    expect((await ctx.prisma.lesson.findUniqueOrThrow({ where: { id: lessons[1].id } })).lineChangedAt).toEqual(lineChangedAt)
  })
})
