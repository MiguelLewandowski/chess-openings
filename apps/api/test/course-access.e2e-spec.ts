import request from 'supertest'
import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter'

describe('Course access (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
    // The production error filter, so the 403 body is the one the web reads.
    app.useGlobalFilters(new HttpExceptionFilter())
    // One open port for the suite: supertest otherwise opens and closes one per request, and the
    // simultaneous redeems would cut each other off.
    await app.listen(0)
  })

  beforeEach(() => resetDatabase(ctx.prisma))

  afterAll(() => app.close())

  const http = () => app.getHttpServer()

  async function tokenFor(email: string, role: 'STUDENT' | 'ADMIN' = 'STUDENT'): Promise<string> {
    await request(http()).post('/api/auth/register').send({ email, password: 'securepass123', name: email })
    if (role === 'ADMIN') await ctx.prisma.user.update({ where: { email }, data: { role } })
    const login = await request(http()).post('/api/auth/login').send({ email, password: 'securepass123' })
    return login.body.token
  }

  async function createCourse(slug: string, accessMode: 'FREE' | 'PAID', lessons = 4, family: string | null = null) {
    const opening = await ctx.prisma.opening.create({
      data: {
        name: slug,
        slug,
        styleTags: [],
        family,
        style: family ? 'BALANCED' : null,
        accessMode,
        lessons: {
          create: Array.from({ length: lessons }, (_, i) => ({
            title: `Lição ${i + 1}`,
            order: i + 1,
            exercises: { create: { title: `Prática ${i + 1}`, type: 'PRACTICE' as const } },
          })),
        },
      },
      include: { lessons: { orderBy: { order: 'asc' } } },
    })
    return opening.lessons.map((lesson) => lesson.id)
  }

  const openLesson = (id: string, token: string) => request(http()).get(`/api/lessons/${id}`).set('Authorization', `Bearer ${token}`)

  async function generate(adminToken: string, body: Record<string, unknown>) {
    return request(http()).post('/api/admin/access-codes').set('Authorization', `Bearer ${adminToken}`).send(body)
  }

  const redeem = (code: string, token: string) =>
    request(http()).post('/api/access/redeem').set('Authorization', `Bearer ${token}`).send({ code })

  it('opens every lesson of a free course', async () => {
    const lessons = await createCourse('abertura-do-bispo', 'FREE')
    const token = await tokenFor('aluno@example.com')

    for (const id of lessons) expect((await openLesson(id, token)).status).toBe(200)
  })

  it('opens only the free sample of a paid course, and says why the rest is locked', async () => {
    const lessons = await createCourse('defesa-siciliana', 'PAID')
    const token = await tokenFor('aluno@example.com')

    const free = await openLesson(lessons[0], token)
    expect(free.status).toBe(200)
    expect(free.body.opening.access).toEqual({ status: 'PUBLISHED', mode: 'PAID', freeLessonCount: 2, granted: false })
    expect((await openLesson(lessons[1], token)).status).toBe(200)
    const locked = await openLesson(lessons[2], token)
    expect(locked.status).toBe(403)
    expect(locked.body).toMatchObject({ code: 'COURSE_LOCKED', course: { slug: 'defesa-siciliana', name: 'defesa-siciliana', language: 'pt' } })
  })

  it('shows on the course page whether the student has the paid course', async () => {
    await createCourse('defesa-siciliana', 'PAID')
    const res = await request(http()).get('/api/openings/defesa-siciliana')
    expect(res.body.access).toEqual({ status: 'PUBLISHED', mode: 'PAID', freeLessonCount: 2, granted: false })
  })

  it('opens the whole paid course after redeeming a code, without spending a second use', async () => {
    const lessons = await createCourse('defesa-siciliana', 'PAID')
    const admin = await tokenFor('admin@example.com', 'ADMIN')
    const token = await tokenFor('aluno@example.com')

    const batch = await generate(admin, { course: 'defesa-siciliana', count: 3, maxUses: 1, note: 'lote Gumroad do criador X' })
    expect(batch.status).toBe(201)
    expect(batch.body).toHaveLength(3)
    const code: string = batch.body[0].code

    const first = await redeem(code.toLowerCase().replace(/-/g, ' '), token)
    expect(first.status).toBe(201)
    expect(first.body).toMatchObject({ course: 'defesa-siciliana', courseName: 'defesa-siciliana', alreadyHadAccess: false })
    expect((await redeem(code, token)).body.alreadyHadAccess).toBe(true)

    for (const id of lessons) expect((await openLesson(id, token)).body.opening.access.granted).toBe(true)
    const page = await request(http()).get('/api/openings/defesa-siciliana').set('Authorization', `Bearer ${token}`)
    expect(page.body.access.granted).toBe(true)

    const listed = await request(http()).get('/api/admin/access-codes?course=defesa-siciliana').set('Authorization', `Bearer ${admin}`)
    const used = listed.body.find((c: { code: string }) => c.code === code)
    expect(used).toMatchObject({ usedCount: 1, maxUses: 1, note: 'lote Gumroad do criador X', redeemedBy: ['aluno@example.com'] })
  })

  it('one code of a family opens every path of it', async () => {
    const lessons = await createCourse('abertura-x-tatico', 'PAID', 3, 'abertura-x')
    const admin = await tokenFor('admin@example.com', 'ADMIN')
    const token = await tokenFor('aluno@example.com')
    const [{ code }] = (await generate(admin, { course: 'abertura-x', count: 1, maxUses: 1 })).body

    expect((await redeem(code, token)).status).toBe(201)
    expect((await openLesson(lessons[2], token)).status).toBe(200)
  })

  it('refuses an invalid, an exhausted and an expired code', async () => {
    await createCourse('defesa-siciliana', 'PAID')
    const admin = await tokenFor('admin@example.com', 'ADMIN')
    const first = await tokenFor('um@example.com')
    const second = await tokenFor('dois@example.com')

    const invalid = await redeem('ZZZZ-ZZZZ-ZZZZ', first)
    expect(invalid.status).toBe(404)
    expect(invalid.body.code).toBe('ACCESS_CODE_INVALID')

    const [{ code: single }] = (await generate(admin, { course: 'defesa-siciliana', count: 1, maxUses: 1 })).body
    await redeem(single, first)
    const exhausted = await redeem(single, second)
    expect(exhausted.status).toBe(409)
    expect(exhausted.body.code).toBe('ACCESS_CODE_EXHAUSTED')

    const [{ code: old }] = (await generate(admin, { course: 'defesa-siciliana', count: 1, maxUses: 5 })).body
    await ctx.prisma.accessCode.update({ where: { code: old }, data: { expiresAt: new Date('2020-01-01') } })
    const expired = await redeem(old, second)
    expect(expired.status).toBe(410)
    expect(expired.body.code).toBe('ACCESS_CODE_EXPIRED')
  })

  it('asks a guest to create an account before redeeming', async () => {
    await createCourse('defesa-siciliana', 'PAID')
    const admin = await tokenFor('admin@example.com', 'ADMIN')
    const guest = (await request(http()).post('/api/auth/guest')).body.token
    const [{ code }] = (await generate(admin, { course: 'defesa-siciliana', count: 1, maxUses: 1 })).body

    const res = await redeem(code, guest)
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('GUEST_CANNOT_REDEEM')
    expect((await ctx.prisma.accessCode.findUniqueOrThrow({ where: { code } })).usedCount).toBe(0)
  })

  it('tells whoever holds a code which course it opens, without an account and without spending it', async () => {
    await createCourse('defesa-siciliana', 'PAID')
    const admin = await tokenFor('admin@example.com', 'ADMIN')
    const [{ code }] = (await generate(admin, { course: 'defesa-siciliana', count: 1, maxUses: 1, note: 'lote X' })).body
    const preview = (value: string) => request(http()).post('/api/access/preview').send({ code: value })

    const ready = await preview(code.toLowerCase())
    expect(ready.status).toBe(200)
    expect(ready.body).toEqual({ course: 'defesa-siciliana', status: 'ready' })
    expect((await ctx.prisma.accessCode.findUniqueOrThrow({ where: { code } })).usedCount).toBe(0)

    await redeem(code, await tokenFor('aluno@example.com'))
    expect((await preview(code)).body).toEqual({ course: 'defesa-siciliana', status: 'used' })
    await ctx.prisma.accessCode.update({ where: { code }, data: { expiresAt: new Date('2020-01-01') } })
    expect((await preview(code)).body.status).toBe('expired')

    for (const wrong of ['ZZZZ-ZZZZ-ZZZZ', 'nada']) {
      const res = await preview(wrong)
      expect(res.status).toBe(404)
      expect(res.body.code).toBe('ACCESS_CODE_INVALID')
    }
  })

  it('spends one use when the same student redeems twice at once, and still sells the last use once', async () => {
    await createCourse('defesa-siciliana', 'PAID')
    const admin = await tokenFor('admin@example.com', 'ADMIN')
    const used = async (code: string) => (await ctx.prisma.accessCode.findUniqueOrThrow({ where: { code } })).usedCount

    for (const maxUses of [5, 1]) {
      const [{ code }] = (await generate(admin, { course: 'defesa-siciliana', count: 1, maxUses })).body
      const student = await tokenFor(`aluno${maxUses}@example.com`)
      const both = await Promise.all([redeem(code, student), redeem(code, student)])
      expect(both.map((res) => res.status)).toEqual([201, 201])
      expect(await used(code)).toBe(1)
    }

    const [{ code: last }] = (await generate(admin, { course: 'defesa-siciliana', count: 1, maxUses: 1 })).body
    const buyers = await Promise.all([1, 2, 3, 4, 5].map((i) => tokenFor(`comprador${i}@example.com`)))
    const race = await Promise.all(buyers.map((token) => redeem(last, token)))
    expect(race.map((res) => res.status).sort()).toEqual([201, 409, 409, 409, 409])
    expect(await used(last)).toBe(1)
    expect(await ctx.prisma.courseAccess.count({ where: { user: { email: { startsWith: 'comprador' } } } })).toBe(1)
  })

  it('requires an account to redeem', async () => {
    expect((await request(http()).post('/api/access/redeem').send({ code: 'ABCD-EFGH-JKMN' })).status).toBe(401)
  })

  it('lets an admin mark a course paid, grant and revoke it by e-mail', async () => {
    const lessons = await createCourse('defesa-siciliana', 'FREE')
    const admin = await tokenFor('admin@example.com', 'ADMIN')
    const token = await tokenFor('aluno@example.com')
    const auth = { Authorization: `Bearer ${admin}` }

    const marked = await request(http()).patch('/api/admin/courses/defesa-siciliana/access').set(auth).send({ mode: 'PAID', freeLessonCount: 1 })
    expect(marked.status).toBe(200)
    expect((await openLesson(lessons[1], token)).status).toBe(403)

    await request(http()).put('/api/admin/course-access').set(auth).send({ email: 'aluno@example.com', course: 'defesa-siciliana' }).expect(200)
    expect((await openLesson(lessons[1], token)).status).toBe(200)

    await request(http())
      .delete('/api/admin/course-access')
      .query({ email: 'aluno@example.com', course: 'defesa-siciliana' })
      .set(auth)
      .expect(204)
    expect((await openLesson(lessons[1], token)).status).toBe(403)
  })

  it('grants and revokes on the account of the address, whatever the case typed', async () => {
    await createCourse('defesa-siciliana', 'PAID')
    const auth = { Authorization: `Bearer ${await tokenFor('admin@example.com', 'ADMIN')}` }
    await tokenFor('aluno@example.com')
    const target = { email: 'Aluno@Example.com', course: 'defesa-siciliana' }

    await request(http()).put('/api/admin/course-access').set(auth).send(target).expect(200)
    expect(await ctx.prisma.courseAccess.count({ where: { user: { email: 'aluno@example.com' } } })).toBe(1)
    await request(http()).delete('/api/admin/course-access').query(target).set(auth).expect(204)
    expect(await ctx.prisma.courseAccess.count()).toBe(0)
    await request(http()).put('/api/admin/course-access').set(auth).send({ ...target, email: 'aluno@example.co' }).expect(404)
  })

  it('stops serving the plan of a lesson once the access is gone, and brings it back with it', async () => {
    const lessons = await createCourse('defesa-siciliana', 'PAID')
    const token = await tokenFor('aluno@example.com')
    const { id: userId } = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'aluno@example.com' } })
    for (const lessonId of [lessons[0], lessons[3]]) {
      const theory = await ctx.prisma.exercise.create({
        data: { title: 'Teoria', type: 'THEORY', lessonId, moves: { create: { san: 'e4', fen: 'x', coachInsights: { comment: 'Plano: dominar o centro.' } } } },
      })
      await ctx.prisma.userProgress.create({ data: { userId, exerciseId: theory.id } })
    }
    const notes = async () => {
      const page = await request(http()).get('/api/openings/defesa-siciliana').set('Authorization', `Bearer ${token}`)
      return page.body.notes.map((note: { lessonId: string }) => note.lessonId)
    }

    await ctx.prisma.courseAccess.create({ data: { userId, course: 'defesa-siciliana', source: 'CODE' } })
    expect(await notes()).toEqual([lessons[0], lessons[3]])
    await ctx.prisma.courseAccess.deleteMany({ where: { userId } })
    expect(await notes()).toEqual([lessons[0]])
    await ctx.prisma.courseAccess.create({ data: { userId, course: 'defesa-siciliana', source: 'CODE' } })
    expect(await notes()).toEqual([lessons[0], lessons[3]])
  })

  it('lets an admin open any lesson, to review a paid course', async () => {
    const lessons = await createCourse('defesa-siciliana', 'PAID')
    const admin = await tokenFor('admin@example.com', 'ADMIN')
    expect((await openLesson(lessons[3], admin)).status).toBe(200)
  })

  it('keeps the admin routes away from students (403)', async () => {
    await createCourse('defesa-siciliana', 'PAID')
    const token = await tokenFor('aluno@example.com')
    const auth = { Authorization: `Bearer ${token}` }

    expect((await generate(token, { course: 'defesa-siciliana', count: 1, maxUses: 1 })).status).toBe(403)
    expect((await request(http()).get('/api/admin/access-codes?course=defesa-siciliana').set(auth)).status).toBe(403)
    expect((await request(http()).patch('/api/admin/courses/defesa-siciliana/access').set(auth).send({ mode: 'FREE' })).status).toBe(403)
    expect((await request(http()).put('/api/admin/course-access').set(auth).send({ email: 'x@y.com', course: 'defesa-siciliana' })).status).toBe(403)
  })

  it('refuses a batch for a course that does not exist or out of bounds', async () => {
    const admin = await tokenFor('admin@example.com', 'ADMIN')
    expect((await generate(admin, { course: 'nada', count: 1, maxUses: 1 })).status).toBe(404)
    await createCourse('defesa-siciliana', 'PAID')
    expect((await generate(admin, { course: 'defesa-siciliana', count: 5000, maxUses: 1 })).status).toBe(400)
  })

  it('stops asking for the reviews of a course the student cannot open, and keeps them for when it opens', async () => {
    const lessons = await createCourse('defesa-siciliana', 'FREE')
    const token = await tokenFor('aluno@example.com')
    const { id: userId } = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'aluno@example.com' } })
    const exercises = await ctx.prisma.exercise.findMany({ where: { lessonId: { in: lessons } }, orderBy: { lesson: { order: 'asc' } } })
    const get = async (path: string) => (await request(http()).get(`/api/progress/${path}`).set('Authorization', `Bearer ${token}`)).body
    const practice = (exerciseId: string) =>
      request(http())
        .post(`/api/progress/${exerciseId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ mistakes: 1, pieceHints: 0, revealedMoves: 0, attemptId: randomUUID() })
    // Everything the student sees that comes from the practices: they always agree.
    const seen = async () => ({
      queue: (await get('reviews/due')).length,
      profile: (await get('profile')).reviews,
      menu: (await get('today')).due,
      missed: new Set((await get('missed-moves')).map((m: { lessonId: string }) => m.lessonId)).size,
    })

    for (const { id } of exercises) expect((await practice(id)).status).toBe(201)
    await ctx.prisma.practiceSubmission.updateMany({ data: { missedMoves: [{ move: 1, fen: 'start', expected: 'e4', played: 'd4' }] } })
    await ctx.prisma.userProgress.updateMany({ data: { nextReview: new Date(Date.now() - 60_000) } })
    const all = { queue: 4, profile: { due: 4, scheduled: 4 }, menu: 4, missed: 4 }
    expect(await seen()).toMatchObject(all)

    // The course becomes paid: the free sample (two lessons) is all that still comes back.
    await ctx.prisma.opening.updateMany({ data: { accessMode: 'PAID' } })
    expect(await seen()).toMatchObject({ queue: 2, profile: { due: 2, scheduled: 2 }, menu: 2, missed: 2 })
    expect((await practice(exercises[0].id)).status).toBe(201)
    const refused = await practice(exercises[3].id)
    expect(refused.status).toBe(403)
    expect(refused.body).toMatchObject({ code: 'COURSE_LOCKED', course: { slug: 'defesa-siciliana' } })

    await ctx.prisma.courseAccess.create({ data: { userId, course: 'defesa-siciliana', source: 'ADMIN' } })
    await ctx.prisma.userProgress.updateMany({ data: { nextReview: new Date(Date.now() - 60_000) } })
    expect(await seen()).toMatchObject(all)
  })

  it('lets an admin practice and review a paid course', async () => {
    const [, , lesson] = await createCourse('defesa-siciliana', 'PAID')
    const token = await tokenFor('admin@example.com', 'ADMIN')
    const { id } = await ctx.prisma.exercise.findFirstOrThrow({ where: { lessonId: lesson } })
    const res = await request(http()).post(`/api/progress/${id}`).set('Authorization', `Bearer ${token}`).send({ mistakes: 0, pieceHints: 0, revealedMoves: 0 })
    expect(res.status).toBe(201)
    await ctx.prisma.userProgress.updateMany({ data: { nextReview: new Date(Date.now() - 60_000) } })
    const due = await request(http()).get('/api/progress/reviews/due').set('Authorization', `Bearer ${token}`)
    expect(due.body).toHaveLength(1)
  })
})
