import { randomUUID } from 'node:crypto'
import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { CONTACT_EMAIL, IngestStudy, PlayerNotFoundError, type GameHistory, type GameHistoryQuery, type ICoachService, type IEngineService, type IGameHistorySource, type PlayedGame } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { LichessGamesSource } from '../src/infrastructure/services/lichess-games.source'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { MAILER, type DevMailer } from '../src/infrastructure/services/mailer'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'

// Names no route may say: the answers are searched for them.
const DRAFT_NAME = 'Defesa Ainda Secreta'
const DRAFT = 'defesa-ainda-secreta'
const LESSON = 'Capitulo Escondido'
const COMMENT = 'COMENTARIO-DE-RASCUNHO'
const AUTHOR = 'Professor Escondido'
const LINE = '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6'

const study = (name: string, lessons: string[], comment: string) =>
  lessons
    .map((title) => `[Event "${title}"]\n[StudyName "${name}"]\n[ChapterName "${title}"]\n[Orientation "black"]\n\n${LINE} {${comment} Plano: jogar ...b5.} *\n`)
    .join('\n')

const engine: IEngineService = { getEvaluationsBatch: async () => ({}) }
const coach: ICoachService = { generateExplanationsBatch: async () => ({}) }

// A visitor whose games follow the draft's line.
class FakeSource implements IGameHistorySource {
  async recentGames({ username }: GameHistoryQuery): Promise<GameHistory> {
    if (username !== 'curioso') throw new PlayerNotFoundError('lichess', username)
    const game = (i: number): PlayedGame => ({
      id: `g${i}`,
      url: `https://lichess.org/g${i}`,
      playedAt: new Date(Date.UTC(2026, 10, 1 + i)).toISOString(),
      speed: 'blitz',
      playerColor: 'black',
      playerRating: 1600,
      opponentRating: 1600,
      result: 'loss',
      opening: { family: 'Sicilian Defense', name: 'Sicilian Defense', eco: 'B50' },
      moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
      evalCpAfterOpening: null,
    })
    return { games: Array.from({ length: 16 }, (_, i) => game(i)), complete: true }
  }
}

describe('Draft course (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp((builder) => builder.overrideProvider(LichessGamesSource).useValue(new FakeSource()))
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    await importCourse('Defesa da Casa', ['Aberta'], 'Texto da casa.')
    await importCourse(DRAFT_NAME, [1, 2, 3].map((n) => `${LESSON} ${n}`), COMMENT, { authored: true })
    await ctx.prisma.courseOffer.create({ data: { course: DRAFT, authorName: AUTHOR, buyUrl: 'https://loja.exemplo.com/secreto' } })
  })

  afterAll(() => app.close())

  const http = () => app.getHttpServer()
  const auth = (token?: string): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {})
  const get = (path: string, token?: string) => request(http()).get(path).set(auth(token))
  const post = (path: string, body: object, token?: string) => request(http()).post(path).set(auth(token)).send(body)

  function importCourse(name: string, lessons: string[], comment: string, options: { authored?: boolean; family?: string; style?: 'TACTICAL' | 'BALANCED' } = {}) {
    return new IngestStudy(new PgnParserService(), engine, coach, app.get(PrismaContentRepository)).execute(study(name, lessons, comment), {
      useAuthorComments: true,
      ...options,
    })
  }

  async function account(email: string, role: 'STUDENT' | 'ADMIN' = 'STUDENT'): Promise<string> {
    const { body } = await post('/api/auth/register', { email, password: 'securepass123', name: 'Aluno' })
    if (role === 'STUDENT') return body.token
    await ctx.prisma.user.update({ where: { email }, data: { role } })
    return (await post('/api/auth/login', { email, password: 'securepass123' })).body.token
  }

  const guest = async (): Promise<string> => (await post('/api/auth/guest', {})).body.token
  const draftRow = () => ctx.prisma.opening.findUniqueOrThrow({ where: { slug: DRAFT }, include: { lessons: { orderBy: { order: 'asc' }, include: { exercises: true } } } })
  const openDraft = async (token: string) => post('/api/course-previews/open', { key: (await draftRow()).previewKey }, token)
  const setStatus = (status: string, token: string, course = DRAFT) => request(http()).patch(`/api/admin/courses/${course}/status`).set(auth(token)).send({ status })

  // Plays every lesson of the draft, forgetting a move in each: whatever a student leaves behind.
  async function playDraft(token: string): Promise<number[]> {
    const statuses: number[] = []
    for (const lesson of (await draftRow()).lessons) {
      const practice = lesson.exercises.find((e) => e.type === 'PRACTICE')
      const res = await post(`/api/progress/${practice?.id}`, { mistakes: 1, pieceHints: 0, revealedMoves: 0, missed: [{ move: 2, played: 'Nc6' }], helped: [], seconds: 30, attemptId: randomUUID() }, token)
      statuses.push(res.status)
    }
    await ctx.prisma.userProgress.updateMany({ data: { nextReview: new Date('2026-01-01') } })
    return statuses
  }

  // Every GET the app registers, so a route added later is checked without touching this file.
  function getRoutes(): string[] {
    interface Layer { route?: { path: string; methods: Record<string, boolean> } }
    const express = app.getHttpAdapter().getInstance() as { _router: { stack: Layer[] } }
    return express._router.stack.flatMap(({ route }) => (route?.methods.get ? [route.path] : []))
  }

  // The routes that say anything of the draft to this reader, whatever id they try.
  async function leaks(token?: string): Promise<string[]> {
    const draft = await draftRow()
    const secrets = [DRAFT_NAME, LESSON, COMMENT, AUTHOR, 'loja.exemplo.com', draft.previewKey ?? 'sem segredo']
    const exercises = draft.lessons.flatMap((l) => l.exercises.map((e) => e.id))
    const ids = [draft.id, ...draft.lessons.map((l) => l.id), ...exercises]
    const candidates = [DRAFT, draft.id, ...draft.lessons.map((l) => l.id), ...exercises]
    const query = { platform: 'lichess', username: 'curioso', source: 'openings', course: DRAFT, lessonId: draft.lessons[0].id }
    const found = new Set<string>()
    for (const route of getRoutes()) {
      const paths = route.includes(':') ? candidates.map((id) => route.replace(/:\w+/g, id)) : [route]
      for (const path of paths) {
        for (const params of [{}, query]) {
          const { text } = await get(path, token).query(params)
          // An id is a leak too, unless it is the one just asked for ("Lesson 'x' not found").
          const asked = `${path} ${Object.values(params).join(' ')}`
          if ([...secrets, ...ids.filter((id) => !asked.includes(id))].some((secret) => (text ?? '').includes(secret))) found.add(route)
        }
      }
    }
    return [...found].sort()
  }

  it('an authored course is born a paid draft with a secret; a house course, free and published', async () => {
    expect(await draftRow()).toMatchObject({ status: 'DRAFT', accessMode: 'PAID', previewKey: expect.stringMatching(/^[\w-]{43}$/) })
    expect(await ctx.prisma.opening.findUniqueOrThrow({ where: { slug: 'defesa-da-casa' } })).toMatchObject({ status: 'PUBLISHED', accessMode: 'FREE', previewKey: null })
  })

  it('no GET route tells of the draft to a visitor, a student, or one who studied it and lost the link', async () => {
    const reader = await account('leitor@example.com')
    await openDraft(reader)
    expect(await playDraft(reader)).toEqual([201, 201, 201])
    // The search itself works: with the link, the same walk finds the course.
    expect(await leaks(reader)).toEqual(
      expect.arrayContaining(['/api/lessons/:id', '/api/openings/:slug', '/api/progress/missed-moves', '/api/progress/notebooks', '/api/progress/profile', '/api/progress/reviews/due', '/api/sparring/starts']),
    )

    const admin = await account('dono@example.com', 'ADMIN')
    await post(`/api/admin/courses/${DRAFT}/preview-link`, {}, admin).expect(200)

    expect(await leaks()).toEqual([])
    expect(await leaks(await account('aluno@example.com'))).toEqual([])
    expect(await leaks(await guest())).toEqual([])
    expect(await leaks(reader)).toEqual([])
  }, 60_000)

  it('is in no list for whoever has the link either, and the link is never told back', async () => {
    const reader = await guest()
    await openDraft(reader).then((res) => expect(res.body).toEqual({ course: DRAFT }))
    const catalog = await get('/api/openings', reader).expect(200)
    expect(catalog.body.map((o: { slug: string }) => o.slug)).toEqual(['defesa-da-casa'])
    expect((await get('/api/openings/covers')).body).toHaveLength(1)

    const { previewKey, lessons } = await draftRow()
    for (const path of [`/api/openings/${DRAFT}`, `/api/lessons/${lessons[2].id}`]) {
      const res = await get(path, reader).expect(200)
      expect(res.text).not.toContain(previewKey)
    }
  })

  it('a guest with the link plays the whole paid course, with its cover', async () => {
    const reader = await guest()
    await openDraft(reader)
    const { body } = await get(`/api/openings/${DRAFT}`, reader).expect(200)
    expect(body.access).toMatchObject({ status: 'DRAFT', mode: 'PAID', granted: true })
    expect(body.cover.moves.length).toBeGreaterThan(0)
    expect(await playDraft(reader)).toEqual([201, 201, 201])
  })

  it('without the link no student opens it or records in it, and the answer is "not found"', async () => {
    const student = await account('aluno@example.com')
    const { lessons } = await draftRow()
    await get(`/api/openings/${DRAFT}`, student).expect(404)
    await get(`/api/lessons/${lessons[0].id}`, student).expect(404)
    expect(await playDraft(student)).toEqual([404, 404, 404])
  })

  it('an admin opens any lesson of a draft by its address, and it stays out of their own lists', async () => {
    const admin = await account('dono@example.com', 'ADMIN')
    const { lessons } = await draftRow()
    const page = await get(`/api/openings/${DRAFT}`, admin).expect(200)
    expect(page.body.access).toMatchObject({ status: 'DRAFT', granted: true })
    for (const lesson of lessons) await get(`/api/lessons/${lesson.id}`, admin).expect(200)
    expect(await playDraft(admin)).toEqual([201, 201, 201])

    expect((await get('/api/openings', admin)).body.map((o: { slug: string }) => o.slug)).toEqual(['defesa-da-casa'])
    expect((await get('/api/progress/reviews/due', admin)).body).toEqual([])
    expect((await get('/api/progress/profile', admin)).text).not.toContain(DRAFT_NAME)
  })

  it('the free lessons in the totals of the profile do not count the draft', async () => {
    const { body } = await get('/api/progress/profile', await account('aluno@example.com')).expect(200)
    expect(body.totalLessons).toBe(1)
  })

  it('the page of the link shows the whole book without an account, and refuses a wrong secret', async () => {
    const { previewKey, lessons } = await draftRow()
    const { body, text } = await post('/api/course-previews/look', { key: previewKey }).expect(200)
    expect(body).toMatchObject({
      course: DRAFT,
      status: 'DRAFT',
      book: { name: DRAFT_NAME, language: 'pt', access: { status: 'DRAFT', granted: true }, offer: { author: { name: AUTHOR } } },
    })
    expect(body.book.lessons.map((l: { id: string }) => l.id)).toEqual(lessons.map((l) => l.id))
    expect(body.book.cover.moves.length).toBeGreaterThan(0)
    expect(text).not.toContain(previewKey)
    const wrong = await post('/api/course-previews/look', { key: 'errado' }).expect(404)
    expect(wrong.body.code).toBe('PREVIEW_LINK_INVALID')
    await post('/api/course-previews/open', { key: previewKey }).expect(401)
  })

  it('the link of a published course says only where its page is', async () => {
    const { previewKey } = await draftRow()
    await setStatus('PUBLISHED', await account('dono@example.com', 'ADMIN')).expect(200)
    const { body } = await post('/api/course-previews/look', { key: previewKey }).expect(200)
    expect(body).toEqual({ course: DRAFT, status: 'PUBLISHED', book: null })
  })

  it('a note about a lesson reaches the house by e-mail, only from who opened the draft', async () => {
    const outbox = () => app.get<DevMailer>(MAILER).outbox.filter((mail) => mail.to === CONTACT_EMAIL)
    const [lesson] = (await draftRow()).lessons
    const { fen } = await ctx.prisma.move.findFirstOrThrow({ where: { exercise: { lessonId: lesson.id, type: 'THEORY' }, coachInsights: { path: ['comment'], string_contains: COMMENT } } })
    const note = { lessonId: lesson.id, move: '3.d4', fen, text: 'Eu diria de outro jeito.' }
    const reader = await guest()
    await post('/api/course-previews/note', note).expect(401)
    await post('/api/course-previews/note', note, reader).expect(404)
    await openDraft(reader)
    await post('/api/course-previews/note', { ...note, text: '  ' }, reader).expect(400)
    expect(outbox()).toEqual([])

    await post('/api/course-previews/note', note, reader).expect(204)
    expect(outbox()).toHaveLength(1)
    expect(outbox()[0].subject).toBe(`Prévia de ${DRAFT_NAME}: ${lesson.title}`)
    for (const said of ['3.d4', note.text, `/lessons/${lesson.id}`, `Como está hoje:\n${COMMENT}`, 'alguém com o link, sem conta']) expect(outbox()[0].text).toContain(said)

    // With an account, the house knows who wrote; without a phrase there, it says nothing of it.
    const professor = await account('professor@example.com')
    await openDraft(professor)
    await post('/api/course-previews/note', { lessonId: lesson.id, text: note.text }, professor).expect(204)
    expect(outbox()[1].text).toContain('Quem escreveu: Aluno')
    expect(outbox()[1].text).not.toContain('Como está hoje')

    // A published course is not written about here, by whoever plays it.
    const published = await ctx.prisma.lesson.findFirstOrThrow({ where: { opening: { slug: 'defesa-da-casa' } } })
    await post('/api/course-previews/note', { ...note, lessonId: published.id }, reader).expect(404)
  })

  it('an admin lists the draft, publishes it, and the preview ends while a bought access stays', async () => {
    const admin = await account('dono@example.com', 'ADMIN')
    const [visitor, buyer] = [await guest(), await account('comprador@example.com')]
    await openDraft(visitor)
    // The buyer had looked at the draft first: the code takes the preview's place.
    await openDraft(buyer)
    const [{ code }] = (await post('/api/admin/access-codes', { course: DRAFT, count: 1, maxUses: 1 }, admin)).body
    await post('/api/access/redeem', { code }, buyer).expect(201)

    const { body: courses } = await get('/api/admin/courses', admin).expect(200)
    expect(courses).toContainEqual(expect.objectContaining({ course: DRAFT, status: 'DRAFT', mode: 'PAID', lessonCount: 3, holders: 1 }))

    await setStatus('PUBLISHED', admin).expect(200)
    const { lessons } = await draftRow()
    await get(`/api/lessons/${lessons[0].id}`, visitor).expect(200)
    await get(`/api/lessons/${lessons[2].id}`, visitor).expect(403)
    await get(`/api/lessons/${lessons[2].id}`, buyer).expect(200)
    expect((await get('/api/openings')).body).toHaveLength(2)

    // Back to draft: gone for everyone but who bought it, under a new link.
    const before = (await draftRow()).previewKey
    await setStatus('DRAFT', admin).expect(200)
    await get(`/api/openings/${DRAFT}`, visitor).expect(404)
    await get(`/api/lessons/${lessons[2].id}`, buyer).expect(200)
    expect((await draftRow()).previewKey).not.toBe(before)
  })

  it('only an admin reaches the admin routes', async () => {
    const student = await account('aluno@example.com')
    await get('/api/admin/courses', student).expect(403)
    await setStatus('PUBLISHED', student).expect(403)
    await post(`/api/admin/courses/${DRAFT}/preview-link`, {}, student).expect(403)
    await setStatus('PUBLISHED', await account('dono@example.com', 'ADMIN'), 'nao-existe').expect(404)
  })

  it('a new path joins the state of its family, and importing again keeps what the admin set', async () => {
    const admin = await account('dono@example.com', 'ADMIN')
    await importCourse('x', ['Um'], COMMENT, { authored: true, family: 'Gambito Parceiro', style: 'BALANCED' })
    await importCourse('x', ['Um'], COMMENT, { family: 'Gambito Parceiro', style: 'TACTICAL' })
    const states = async () => ctx.prisma.opening.findMany({ where: { family: 'gambito-parceiro' }, select: { status: true, accessMode: true, previewKey: true } })
    const [first, second] = await states()
    expect(first).toMatchObject({ status: 'DRAFT', accessMode: 'PAID' })
    expect(second).toEqual(first)

    await setStatus('PUBLISHED', admin, 'gambito-parceiro').expect(200)
    await importCourse('x', ['Um'], COMMENT, { authored: true, family: 'Gambito Parceiro', style: 'BALANCED' })
    expect((await states()).map((s) => s.status)).toEqual(['PUBLISHED', 'PUBLISHED'])
  })

  it('refuses to choose a path of a draft family as if it did not exist', async () => {
    await importCourse('x', ['Um'], COMMENT, { authored: true, family: 'Gambito Parceiro', style: 'BALANCED' })
    const res = await request(http()).put('/api/openings/gambito-parceiro/choice').set(auth(await account('aluno@example.com'))).send({ style: 'BALANCED' })
    expect(res.status).toBe(404)
  })
})
