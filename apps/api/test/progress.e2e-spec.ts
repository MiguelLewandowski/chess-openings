import request from 'supertest'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG, studyDaysBetween } from '@chess-openings/domain'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const PERFECT_RUN = { mistakes: 0, pieceHints: 0, revealedMoves: 0 }

// A resend answers what was recorded; the celebration belongs to the first answer only.
function recorded(body: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'celebration'))
}

describe('ProgressController (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string
  let exerciseId: string

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)

    const register = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'student@example.com', password: 'securepass123', name: 'Student' })
    token = register.body.token

    const opening = await ctx.prisma.opening.create({
      data: {
        name: 'Italian Game',
        slug: 'italian-game',
        styleTags: [],
        lessons: {
          create: {
            title: 'Giuoco Piano',
            order: 1,
            exercises: { create: { title: 'Practice', type: 'PRACTICE' } },
          },
        },
      },
      include: { lessons: { include: { exercises: true } } },
    })
    exerciseId = opening.lessons[0].exercises[0].id
  })

  afterAll(() => app.close())

  it('POST /api/progress/:id without token → 401', async () => {
    const res = await request(app.getHttpServer()).post(`/api/progress/${exerciseId}`).send(PERFECT_RUN)
    expect(res.status).toBe(401)
  })

  it('POST /api/progress/:id with a perfect run → 201 + creates UserProgress and pays 15 XP', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/progress/${exerciseId}`)
      .set('Authorization', `Bearer ${token}`)
      .send(PERFECT_RUN)

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ quality: 5, xpEarned: 15, intervalDays: 1 })

    const progress = await ctx.prisma.userProgress.findFirst({ where: { exerciseId } })
    expect(progress).not.toBeNull()
    expect(progress?.repetitions).toBe(1)
  })

  it('POST /api/progress/:id rejects the old quality-only body → 400', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/progress/${exerciseId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quality: 5 })
    expect(res.status).toBe(400)
  })

  it('A completion once the review is due grows the SM-2 interval', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`

    await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(PERFECT_RUN)
    const afterFirst = await ctx.prisma.userProgress.findFirst({ where: { exerciseId } })
    await ctx.prisma.userProgress.updateMany({ where: { exerciseId }, data: { nextReview: new Date(Date.now() - 86_400_000) } })

    const res = await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(PERFECT_RUN)
    const afterSecond = await ctx.prisma.userProgress.findFirst({ where: { exerciseId } })

    // A review of a line still being learned (interval of 1 day) pays 10, not the 15 of a new line.
    expect(res.body).toMatchObject({ xpEarned: 10, intervalDays: 6, celebration: { xpBreakdown: { kind: 'hardReview', total: 10 } } })
    expect(afterSecond!.interval).toBeGreaterThan(afterFirst!.interval)
    expect(afterSecond!.repetitions).toBe(2)
  })

  // Audit 14/12, U4: redoing a lesson on the same day turned "tomorrow" into "in 6 days".
  it('Redoing the lesson before the review is due keeps the review date and pays half XP', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    const oneSlip = { ...PERFECT_RUN, mistakes: 1 }

    const first = await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(oneSlip)
    const second = await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(oneSlip)
    const progress = await ctx.prisma.userProgress.findFirst({ where: { exerciseId } })

    expect(first.body).toMatchObject({ quality: 4, xpEarned: 8, intervalDays: 1 })
    // The slip of the second run is a corrected mistake in a review (10 XP), halved for being early.
    expect(second.body).toMatchObject({ quality: 4, xpEarned: 5, intervalDays: 1 })
    // The same Brasília day; only the 8 hours since the last practice are counted again.
    expect(studyDaysBetween(new Date(first.body.nextReview), new Date(second.body.nextReview))).toBe(0)
    expect(progress).toMatchObject({ repetitions: 1, interval: 1 })
    expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id: progress!.userId } })).xp).toBe(13)
  })

  it('A run with too much help fails the line: review tomorrow and less XP', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`

    const res = await request(http)
      .post(`/api/progress/${exerciseId}`)
      .set('Authorization', auth)
      .send({ mistakes: 1, pieceHints: 0, revealedMoves: 1 })

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ quality: 2, xpEarned: 4, intervalDays: 1 })
    const progress = await ctx.prisma.userProgress.findFirst({ where: { exerciseId } })
    expect(progress?.repetitions).toBe(0)
  })

  it('A completion carries the celebration: XP parts, level, daily goal, streak, milestones and the course', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/progress/${exerciseId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ ...PERFECT_RUN, bestCombo: 8 })

    expect(res.status).toBe(201)
    expect(res.body.xpEarned).toBe(17)
    expect(res.body.celebration).toMatchObject({
      xpBreakdown: { kind: 'new', base: 10, perfectBonus: 5, correctionBonus: 0, comboBonus: 2, total: 17 },
      levelBefore: { level: 1, xpIntoLevel: 0 },
      levelAfter: { level: 1, xpIntoLevel: 17 },
      dailyGoal: { xp: 17, goal: 20, reached: false, reachedNow: false },
      streak: 1,
      newAchievements: ['first-lesson', 'perfect-run', 'course-finished'],
      course: { completedLessons: 1, totalLessons: 1 },
    })
    const unlocked = await ctx.prisma.userAchievement.findMany({ select: { key: true } })
    expect(unlocked.map((a) => a.key).sort()).toEqual(['course-finished', 'first-lesson', 'perfect-run'])
  })

  it('A milestone is celebrated once: the next run does not list it again', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(PERFECT_RUN)

    const again = await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(PERFECT_RUN)

    // 15 + 5 XP (an early review, half of 10) reaches the default goal of 20: that one is new, the first run's are not.
    expect(again.body.celebration.newAchievements).toEqual(['daily-goal'])
  })

  it('Reaching the daily goal is told on the run that crosses it and unlocks its milestone', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    await request(http).patch('/api/progress/daily-goal').set('Authorization', auth).send({ goal: 10 })

    const res = await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(PERFECT_RUN)

    expect(res.body.celebration.dailyGoal).toMatchObject({ xp: 15, goal: 10, reached: true, reachedNow: true })
    expect(res.body.celebration.newAchievements).toContain('daily-goal')
  })

  it('PATCH /api/progress/daily-goal saves an offered goal and refuses any other', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`

    const ok = await request(http).patch('/api/progress/daily-goal').set('Authorization', auth).send({ goal: 50 })
    const bad = await request(http).patch('/api/progress/daily-goal').set('Authorization', auth).send({ goal: 15 })
    const today = await request(http).get('/api/progress/today').set('Authorization', auth)

    expect(ok.status).toBe(200)
    expect(bad.status).toBe(400)
    expect(today.body).toMatchObject({ dailyGoal: { xp: 0, goal: 50, reached: false }, goalChosen: true, streak: 0 })
  })

  it('A missed day is one of the two days off of the week', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    const user = await ctx.prisma.user.findFirstOrThrow({ where: { email: 'student@example.com' } })
    await ctx.prisma.user.update({
      where: { id: user.id },
      data: { streak: 5, lastStudyDate: new Date(Date.now() - 2 * 86_400_000) },
    })

    const profileBefore = await request(http).get('/api/progress/profile').set('Authorization', auth)
    const res = await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(PERFECT_RUN)

    expect(profileBefore.body.streak).toBe(5)
    expect(res.body.celebration).toMatchObject({ streak: 6, usedFreezes: 1 })
    expect(await ctx.prisma.user.findUnique({ where: { id: user.id } })).toMatchObject({ streak: 6, bestStreak: 6, frozenDays: [expect.any(String)] })
  })

  it('GET /api/progress/profile lists the milestones and the day\'s goal', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(PERFECT_RUN)

    const res = await request(http).get('/api/progress/profile').set('Authorization', auth)

    expect(res.body.today).toMatchObject({ dailyGoal: { xp: 15, goal: 20 }, goalChosen: false, streak: 1, streakFreezes: 2 })
    expect(res.body.achievements.map((a: { key: string }) => a.key)).toEqual(['first-lesson', 'perfect-run', 'course-finished'])
    expect(res.body.nextAchievement).toMatchObject({ key: 'streak-3', current: 1, target: 3 })
    expect(res.body.upcomingAchievements).toHaveLength(3)
    expect(res.body.upcomingAchievements[0]).toEqual(res.body.nextAchievement)
    expect(res.body.openings.some((o: { lastStudiedAt: string | null }) => o.lastStudiedAt !== null)).toBe(true)
  })

  describe('pomodoro', () => {
    const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString()
    const focus = { startedAt: minutesAgo(26), endedAt: minutesAgo(1) }

    it('A finished focus with an exercise in it pays the bonus once, even if claimed twice', async () => {
      const http = app.getHttpServer()
      const auth = `Bearer ${token}`
      await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send({ ...PERFECT_RUN, attemptId: '3f2b8c1e-6d4a-4f7b-9a1c-2e5d8b7f0a11' })
      // The run was recorded now; pull it inside the focus window.
      await ctx.prisma.practiceSubmission.updateMany({ data: { createdAt: new Date(Date.now() - 10 * 60_000) } })

      const first = await request(http).post('/api/progress/pomodoro').set('Authorization', auth).send(focus)
      const again = await request(http).post('/api/progress/pomodoro').set('Authorization', auth).send(focus)

      expect(first.status).toBe(200)
      expect(first.body).toMatchObject({ counted: true, xpEarned: 5, reason: null, today: { pomodorosToday: 1, dailyGoal: { xp: 20 } } })
      expect(first.body.newAchievements).toContain('pomodoro-1')
      expect(again.body).toMatchObject({ counted: false, xpEarned: 0, reason: 'overlap', today: { pomodorosToday: 1 } })
      const user = await ctx.prisma.user.findFirstOrThrow({ where: { email: 'student@example.com' } })
      expect(user.xp).toBe(20)
    })

    it('Simultaneous claims of overlapping focus blocks pay only one bonus', async () => {
      const http = app.getHttpServer()
      const auth = `Bearer ${token}`
      await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send({ ...PERFECT_RUN, attemptId: '5f2b8c1e-6d4a-4f7b-9a1c-2e5d8b7f0a11' })
      await ctx.prisma.practiceSubmission.updateMany({ data: { createdAt: new Date(Date.now() - 10 * 60_000) } })
      // Different starts (the unique index alone would not stop them), all over the same minutes.
      const claims = [0, 1, 2, 3, 4, 5].map((s) => ({ startedAt: new Date(Date.now() - 26 * 60_000 - s * 1000).toISOString(), endedAt: minutesAgo(1) }))

      const answers = await Promise.all(claims.map((claim) => request(http).post('/api/progress/pomodoro').set('Authorization', auth).send(claim)))

      expect(answers.filter((res) => res.body.counted === true)).toHaveLength(1)
      expect(await ctx.prisma.pomodoroSession.count()).toBe(1)
      const user = await ctx.prisma.user.findFirstOrThrow({ where: { email: 'student@example.com' } })
      expect(user.xp).toBe(20)
    })

    it('A focus with no exercise finished pays nothing and says why', async () => {
      const res = await request(app.getHttpServer()).post('/api/progress/pomodoro').set('Authorization', `Bearer ${token}`).send(focus)

      expect(res.body).toMatchObject({ counted: false, xpEarned: 0, reason: 'no-practice', today: { pomodorosToday: 0 } })
      expect(await ctx.prisma.pomodoroSession.count()).toBe(0)
    })

    it('A focus that has not ended yet is refused', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/progress/pomodoro')
        .set('Authorization', `Bearer ${token}`)
        .send({ startedAt: minutesAgo(5), endedAt: new Date(Date.now() + 20 * 60_000).toISOString() })

      expect(res.body).toMatchObject({ counted: false, reason: 'not-finished' })
    })

    it('Invalid dates → 400', async () => {
      const res = await request(app.getHttpServer()).post('/api/progress/pomodoro').set('Authorization', `Bearer ${token}`).send({ startedAt: 'ontem' })
      expect(res.status).toBe(400)
    })
  })

  it('Runs finishing at the same time all count: no lost update of the daily XP', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444']

    const answers = await Promise.all(ids.map((attemptId) => request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send({ ...PERFECT_RUN, attemptId })))

    const paid = answers.reduce((sum, res) => sum + (res.body.xpEarned as number), 0)
    const user = await ctx.prisma.user.findFirstOrThrow({ where: { email: 'student@example.com' } })
    expect(answers.map((res) => res.status)).toEqual([201, 201, 201, 201])
    expect(user.xp).toBe(paid)
    expect(user.dailyXp).toBe(paid)
  })

  it('GET /api/progress/today answers what the menu shows: the day, the level and the cards due', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    const shell = async () => (await request(http).get('/api/progress/today').set('Authorization', auth)).body
    expect(await shell()).toMatchObject({ due: 0, xp: 0, level: { level: 1, xpIntoLevel: 0, xpForNextLevel: 100 }, streak: 0, lastStudyDate: null })

    await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(PERFECT_RUN)
    expect(await shell()).toMatchObject({ due: 0, xp: 15, level: { xpIntoLevel: 15 }, streak: 1, lastStudyDate: expect.any(String), dailyGoal: { xp: 15 } })

    await ctx.prisma.userProgress.updateMany({ data: { nextReview: new Date(Date.now() - 60_000) } })
    const profile = await request(http).get('/api/progress/profile').set('Authorization', auth)
    expect(await shell()).toMatchObject({ due: 1, xp: profile.body.xp, level: profile.body.level })
    expect(profile.body.reviews.due).toBe(1)
  })

  it('POST /api/progress/:exerciseId for an exercise that does not exist → 404', async () => {
    const res = await request(app.getHttpServer()).post('/api/progress/nope').set('Authorization', `Bearer ${token}`).send(PERFECT_RUN)
    expect(res.status).toBe(404)
  })

  it('GET /api/progress/profile without token → 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/progress/profile')
    expect(res.status).toBe(401)
  })

  it('GET /api/progress/profile reflects XP, streak and lesson progress after a completion', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`

    await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(PERFECT_RUN)
    const res = await request(http).get('/api/progress/profile').set('Authorization', auth)

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      email: 'student@example.com',
      xp: 15,
      streak: 1,
      lessonsCompleted: 1,
      totalLessons: 1,
      reviews: { due: 0, scheduled: 1, mastered: 0 },
      openings: [{ slug: 'italian-game', completedLessons: 1, totalLessons: 1 }],
    })
    expect(res.body.reviews.nextReview).not.toBeNull()
    expect(res.body.level).toEqual({ level: 1, xpIntoLevel: 15, xpForNextLevel: 100 })
    expect(res.body.lastRunLength).toBe(1)
    // Every lesson of the only course is done: nothing to read next, the plan sends to the library.
    expect(res.body.continueLesson).toBeNull()
  })

  describe('the next lesson (the book on the library desk)', () => {
    const ROOK_ENDING = '6k1/8/8/8/8/8/8/R5K1 w - - 0 1'
    // A course whose lessons are one white move from `initialFen`.
    async function course(slug: string, lessons: number, initialFen: string | null = null) {
      const opening = await ctx.prisma.opening.create({
        data: {
          name: slug,
          slug,
          styleTags: [],
          lessons: {
            create: Array.from({ length: lessons }, (_, i) => ({
              title: `${slug} ${i + 1}`,
              order: i + 1,
              exercises: { create: { title: 'Practice', type: 'PRACTICE' as const, initialFen, moves: { create: { san: 'e4', fen: 'after e4' } } } },
            })),
          },
        },
        include: { lessons: { include: { exercises: true }, orderBy: { order: 'asc' } } },
      })
      return opening.lessons.map((l) => l.exercises[0].id)
    }
    const play = (id: string) => request(app.getHttpServer()).post(`/api/progress/${id}`).set('Authorization', `Bearer ${token}`).send(PERFECT_RUN).expect(201)
    const next = async (query = '') => (await request(app.getHttpServer()).get(`/api/progress/profile${query}`).set('Authorization', `Bearer ${token}`)).body.continueLesson

    it('goes back to the book a new student opened and left, instead of the suggested first one', async () => {
      await course('primeiros-passos-como-as-pecas-se-movem', 10)
      await course('sistema-londres', 15)
      const bishop = await course('abertura-do-bispo', 15)
      expect((await next())?.openingSlug).not.toBe('abertura-do-bispo')

      const { lessonId } = await ctx.prisma.exercise.findUniqueOrThrow({ where: { id: bishop[0] } })
      await request(app.getHttpServer()).post('/api/events').set('Authorization', `Bearer ${token}`).send({ type: 'lesson_start', lessonId }).expect(204)

      expect(await next()).toMatchObject({ openingSlug: 'abertura-do-bispo', lessonOrder: 1, hasProgress: true })
    })

    it('passes a finished course, on to the one furthest along, and never offers a lesson already done', async () => {
      const bishop = await course('abertura-do-bispo', 15)
      const london = await course('sistema-londres', 15)
      const endgames = await course('finais-de-bispo-e-cavalo', 5, ROOK_ENDING)
      for (const id of [bishop[0], london[0], london[1], ...endgames]) await play(id)

      expect(await next()).toMatchObject({ openingSlug: 'sistema-londres', lessonTitle: 'sistema-londres 3', lessonOrder: 3, hasProgress: false, remainingLessons: 13 })
    })

    it('does not change the course because an old line was reviewed', async () => {
      const bishop = await course('abertura-do-bispo', 15)
      const london = await course('sistema-londres', 15)
      for (const id of [bishop[0], london[0], london[1]]) await play(id)
      expect(await next()).toMatchObject({ lessonTitle: 'sistema-londres 3' })

      await play(bishop[0])
      expect(await next()).toMatchObject({ lessonTitle: 'sistema-londres 3' })
    })

    it('offers an opening, in the language of the reader, to whoever already knows how the pieces move', async () => {
      await course('finais-que-todo-mundo-deveria-conhecer', 3, ROOK_ENDING)
      await ctx.prisma.opening.create({
        data: { name: 'Primeiros passos', slug: FIRST_STEPS_SLUG, styleTags: [], isTutorial: true, lessons: { create: { title: 'O peão', order: 1, exercises: { create: { title: 'Practice' } } } } },
      })
      await ctx.prisma.opening.create({
        data: { name: 'Caro-Kann', slug: 'zz-caro-kann', styleTags: [], language: 'en', lessons: { create: { title: 'Exchange', order: 1, exercises: { create: { title: 'Practice' } } } } },
      })

      expect(await next()).toMatchObject({ openingSlug: FIRST_STEPS_SLUG })
      expect(await next('?skip=rules&locale=pt')).toMatchObject({ openingSlug: 'italian-game' })
      expect(await next('?skip=rules&locale=en')).toMatchObject({ openingSlug: 'zz-caro-kann' })
    })
  })

  it('GET /api/progress/profile points a new user to the first lesson, showing its final position', async () => {
    const practice = await ctx.prisma.exercise.findUniqueOrThrow({ where: { id: exerciseId } })
    const e4 = await ctx.prisma.move.create({ data: { san: 'e4', fen: 'fen-after-e4', exerciseId } })
    await ctx.prisma.move.create({ data: { san: 'e5', fen: 'fen-after-e5', exerciseId, parentId: e4.id } })

    const res = await request(app.getHttpServer()).get('/api/progress/profile').set('Authorization', `Bearer ${token}`)

    expect(res.body.continueLesson).toMatchObject({
      lessonId: practice.lessonId,
      fen: 'fen-after-e5',
      hasProgress: false,
      remainingLessons: 1,
    })
  })

  it('GET /api/progress/profile leaves THEORY exercises out of the review stats', async () => {
    const practice = await ctx.prisma.exercise.findUniqueOrThrow({ where: { id: exerciseId } })
    const theory = await ctx.prisma.exercise.create({
      data: { title: 'Theory', type: 'THEORY', lessonId: practice.lessonId },
    })
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`

    await request(http).post(`/api/progress/${theory.id}`).set('Authorization', auth).send(PERFECT_RUN)
    const res = await request(http).get('/api/progress/profile').set('Authorization', auth)

    expect(res.body.lessonsCompleted).toBe(1)
    expect(res.body.reviews).toMatchObject({ scheduled: 0, mastered: 0, nextReview: null })
  })

  it('GET /api/progress/profile reports a broken streak as 0', async () => {
    // Past any two days off a week.
    const eightDaysAgo = new Date(Date.now() - 8 * 86_400_000)
    await ctx.prisma.user.update({
      where: { email: 'student@example.com' },
      data: { streak: 5, bestStreak: 5, lastStudyDate: eightDaysAgo },
    })

    const res = await request(app.getHttpServer()).get('/api/progress/profile').set('Authorization', `Bearer ${token}`)

    expect(res.body).toMatchObject({ streak: 0, bestStreak: 5 })
  })

  it('A failed completion still completes the lesson, so the trail never locks again', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    const practice = await ctx.prisma.exercise.findUniqueOrThrow({ where: { id: exerciseId }, include: { lesson: true } })

    await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send({ mistakes: 3, pieceHints: 0, revealedMoves: 2 })
    const res = await request(http)
      .get(`/api/progress/openings/${practice.lesson.openingId}/completed-lessons`)
      .set('Authorization', auth)

    expect(res.body).toEqual([practice.lessonId])
  })

  // A line of `count` student moves, each answered by the opponent.
  async function addLine(id: string, count: number) {
    let parentId: string | null = null
    for (let i = 0; i < count; i++) {
      const own: { id: string } = await ctx.prisma.move.create({ data: { san: `own${i}`, fen: `own${i}`, exerciseId: id, parentId } })
      const reply: { id: string } = await ctx.prisma.move.create({ data: { san: `reply${i}`, fen: `reply${i}`, exerciseId: id, parentId: own.id, isOpponentResponse: true } })
      parentId = reply.id
    }
  }

  it('A one-move card whose move was shown is graded as forgotten, at the XP it always paid; a line is not', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    const { lessonId } = await ctx.prisma.exercise.findUniqueOrThrow({ where: { id: exerciseId } })
    const trap = await ctx.prisma.exercise.create({ data: { title: 'Armadilha: 4.Ng5', type: 'PRACTICE', cardKind: 'TRAP', lessonId } })
    await addLine(trap.id, 1)
    await addLine(exerciseId, 3)
    const shown = { mistakes: 0, pieceHints: 0, revealedMoves: 1 }

    const card = await request(http).post(`/api/progress/${trap.id}`).set('Authorization', auth).send(shown)
    const line = await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(shown)

    expect(card.body).toMatchObject({ quality: 1, xpEarned: 6, intervalDays: 1 })
    expect(line.body).toMatchObject({ quality: 3, xpEarned: 6, intervalDays: 1 })
    expect(await ctx.prisma.userProgress.findFirst({ where: { exerciseId: trap.id } })).toMatchObject({ repetitions: 0 })
    expect(await ctx.prisma.userProgress.findFirst({ where: { exerciseId } })).toMatchObject({ repetitions: 1 })
  })

  it('A Critical card is recorded but has no review date of its own: queue, deck and profile leave it out', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    const { lessonId } = await ctx.prisma.exercise.findUniqueOrThrow({ where: { id: exerciseId } })
    const critical = await ctx.prisma.exercise.create({ data: { title: 'Crítica: após 1...e5', type: 'PRACTICE', cardKind: 'CRITICAL', lessonId } })

    const res = await request(http).post(`/api/progress/${critical.id}`).set('Authorization', auth).send(PERFECT_RUN)
    expect(res.body).toMatchObject({ quality: 5, xpEarned: 15, intervalDays: null, nextReview: null })
    await request(http).post(`/api/progress/${exerciseId}`).set('Authorization', auth).send(PERFECT_RUN)
    await ctx.prisma.userProgress.updateMany({ data: { nextReview: new Date(Date.now() - 60_000) } })

    const [due, deck, profile] = await Promise.all(
      ['/api/progress/reviews/due', '/api/progress/reviews/deck', '/api/progress/profile'].map((path) => request(http).get(path).set('Authorization', auth)),
    )
    expect(due.body.map((r: { exercise: { id: string } }) => r.exercise.id)).toEqual([exerciseId])
    expect(deck.body).toMatchObject({ total: 1, due: 1 })
    expect(profile.body.reviews).toMatchObject({ scheduled: 1, due: 1 })
    expect(await ctx.prisma.userProgress.count()).toBe(2)
  })

  it('A Trap card does not complete its lesson but comes back in the due reviews', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    const practice = await ctx.prisma.exercise.findUniqueOrThrow({ where: { id: exerciseId }, include: { lesson: true } })
    const card = await ctx.prisma.exercise.create({
      data: { title: 'Armadilha: 4.Ng5', type: 'PRACTICE', cardKind: 'TRAP', lessonId: practice.lessonId },
    })

    await request(http).post(`/api/progress/${card.id}`).set('Authorization', auth).send(PERFECT_RUN)
    const completed = await request(http)
      .get(`/api/progress/openings/${practice.lesson.openingId}/completed-lessons`)
      .set('Authorization', auth)
    expect(completed.body).toEqual([])

    await ctx.prisma.userProgress.updateMany({ where: { exerciseId: card.id }, data: { nextReview: new Date(Date.now() - 60_000) } })
    const due = await request(http).get('/api/progress/reviews/due').set('Authorization', auth)
    expect(due.body).toHaveLength(1)
    expect(due.body[0].exercise).toMatchObject({ id: card.id, cardKind: 'TRAP', title: 'Armadilha: 4.Ng5', studentMoves: 0 })
  })

  it('GET /api/progress/reviews/deck without token → 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/progress/reviews/deck')
    expect(res.status).toBe(401)
  })

  it('GET /api/progress/reviews/deck lists the whole deck by course and kind, the due ones counted apart', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    const empty = await request(http).get('/api/progress/reviews/deck').set('Authorization', auth)
    expect(empty.status).toBe(200)
    expect(empty.body).toEqual({ total: 0, due: 0, nextReview: null, courses: [] })

    const practice = await ctx.prisma.exercise.findUniqueOrThrow({ where: { id: exerciseId } })
    const trap = await ctx.prisma.exercise.create({
      data: { title: 'Armadilha: 4.Ng5', type: 'PRACTICE', cardKind: 'TRAP', lessonId: practice.lessonId },
    })
    // A tutorial is never reviewed, so it is not in the deck either.
    const tutorial = await ctx.prisma.opening.create({
      data: {
        name: 'Primeiros passos',
        slug: 'primeiros-passos',
        styleTags: [],
        isTutorial: true,
        lessons: { create: { title: 'A torre', order: 1, exercises: { create: { title: 'Practice', type: 'PRACTICE' } } } },
      },
      include: { lessons: { include: { exercises: true } } },
    })
    for (const id of [exerciseId, trap.id, tutorial.lessons[0].exercises[0].id]) {
      await request(http).post(`/api/progress/${id}`).set('Authorization', auth).send(PERFECT_RUN)
    }
    await ctx.prisma.userProgress.updateMany({ where: { exerciseId }, data: { nextReview: new Date(Date.now() - 60_000) } })

    const deck = await request(http).get('/api/progress/reviews/deck').set('Authorization', auth)
    expect(deck.status).toBe(200)
    expect(deck.body).toMatchObject({ total: 2, due: 1 })
    expect(typeof deck.body.nextReview).toBe('string')
    expect(deck.body.courses).toHaveLength(1)
    expect(deck.body.courses[0]).toMatchObject({
      slug: 'italian-game',
      name: 'Italian Game',
      total: 2,
      due: 1,
      kinds: { LINE: { total: 1, due: 1 }, TRAP: { total: 1, due: 0 } },
    })

    // The deck and the queue of the day agree on what is due.
    const due = await request(http).get('/api/progress/reviews/due').set('Authorization', auth)
    expect(due.body).toHaveLength(deck.body.due)
  })

  it('A tutorial pays XP and completes its lesson, but never comes back as a review', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    const tutorial = await ctx.prisma.opening.create({
      data: {
        name: 'Primeiros passos',
        slug: 'primeiros-passos',
        styleTags: [],
        isTutorial: true,
        lessons: { create: { title: 'A torre', order: 1, exercises: { create: { title: 'Practice', type: 'PRACTICE' } } } },
      },
      include: { lessons: { include: { exercises: true } } },
    })
    const lesson = tutorial.lessons[0]
    // A tutorial lesson starts from its own teaching position, not from the opening.
    await ctx.prisma.exercise.update({ where: { id: lesson.exercises[0].id }, data: { initialFen: '6k1/8/8/8/8/8/8/R5K1 w - - 0 1' } })
    const rookMove = await ctx.prisma.move.create({ data: { san: 'Ra8+', fen: 'fen-after-ra8', exerciseId: lesson.exercises[0].id } })
    await ctx.prisma.move.create({ data: { san: 'Kh7', fen: 'fen-after-kh7', exerciseId: lesson.exercises[0].id, parentId: rookMove.id } })

    const res = await request(http).post(`/api/progress/${lesson.exercises[0].id}`).set('Authorization', auth).send(PERFECT_RUN)
    expect(res.body).toMatchObject({ quality: 5, xpEarned: 15, intervalDays: null, nextReview: null })

    const completed = await request(http).get(`/api/progress/openings/${tutorial.id}/completed-lessons`).set('Authorization', auth)
    expect(completed.body).toEqual([lesson.id])

    await ctx.prisma.userProgress.updateMany({ data: { nextReview: new Date(Date.now() - 60_000) } })
    const due = await request(http).get('/api/progress/reviews/due').set('Authorization', auth)
    expect(due.body).toEqual([])

    const catalog = await request(http).get('/api/openings')
    expect(catalog.body.map((o: { slug: string; isTutorial: boolean }) => [o.slug, o.isTutorial])).toEqual([
      ['primeiros-passos', true],
      ['italian-game', false],
    ])
  })

  it('The tutorials go in the order a beginner takes them, and a finished one hands over to the next', async () => {
    const http = app.getHttpServer()
    const auth = `Bearer ${token}`
    // By name "Fundamentos" comes first; the beginner needs how the pieces move first.
    const tutorial = (name: string, slug: string) =>
      ctx.prisma.opening.create({
        data: {
          name,
          slug,
          styleTags: [],
          isTutorial: true,
          lessons: { create: { title: 'Lição', order: 1, exercises: { create: { title: 'Practice', type: 'PRACTICE', initialFen: '6k1/8/8/8/8/8/8/R5K1 w - - 0 1' } } } },
        },
        include: { lessons: { include: { exercises: true } } },
      })
    const fundamentals = await tutorial('Fundamentos: do primeiro lance à primeira abertura', FUNDAMENTALS_SLUG)
    const firstSteps = await tutorial('Primeiros passos: como as peças se movem', FIRST_STEPS_SLUG)
    for (const course of [firstSteps, fundamentals]) {
      await ctx.prisma.move.create({ data: { san: 'Ra8#', fen: 'fen-after-ra8', exerciseId: course.lessons[0].exercises[0].id } })
    }

    const catalog = await request(http).get('/api/openings')
    expect(catalog.body.map((o: { slug: string }) => o.slug)).toEqual([FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG, 'italian-game'])

    const continueSlug = async () =>
      (await request(http).get('/api/progress/profile').set('Authorization', auth)).body.continueLesson?.openingSlug ?? null
    expect(await continueSlug()).toBe(FIRST_STEPS_SLUG)

    await request(http).post(`/api/progress/${firstSteps.lessons[0].exercises[0].id}`).set('Authorization', auth).send(PERFECT_RUN)
    expect(await continueSlug()).toBe(FUNDAMENTALS_SLUG)

    // After the last tutorial, an opening: the same book the library puts on the desk.
    await request(http).post(`/api/progress/${fundamentals.lessons[0].exercises[0].id}`).set('Authorization', auth).send(PERFECT_RUN)
    expect(await continueSlug()).toBe('italian-game')
  })
})

// The web resends a finished run when the first answer is lost (timeout, failed request, a
// reload after a deploy). The run's attemptId makes the resend harmless.
describe('ProgressController idempotent completion (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string
  let exerciseId: string
  const ATTEMPT = '3f2b8c1e-6d4a-4f7b-9a1c-2e5d8b7f0a11'
  const OTHER_ATTEMPT = '9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f'

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    const register = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'student@example.com', password: 'securepass123', name: 'Student' })
    token = register.body.token
    const opening = await ctx.prisma.opening.create({
      data: {
        name: 'Italian Game',
        slug: 'italian-game',
        styleTags: [],
        lessons: { create: { title: 'Giuoco Piano', order: 1, exercises: { create: { title: 'Practice', type: 'PRACTICE' } } } },
      },
      include: { lessons: { include: { exercises: true } } },
    })
    exerciseId = opening.lessons[0].exercises[0].id
  })

  afterAll(() => app.close())

  const send = (body: object) =>
    request(app.getHttpServer()).post(`/api/progress/${exerciseId}`).set('Authorization', `Bearer ${token}`).send(body)
  const userState = () => ctx.prisma.user.findUniqueOrThrow({ where: { email: 'student@example.com' }, select: { xp: true, streak: true } })
  const progress = () => ctx.prisma.userProgress.findFirstOrThrow({ where: { exerciseId } })

  it('the same attemptId twice pays the XP once, advances SM-2 once and answers the same', async () => {
    const first = await send({ ...PERFECT_RUN, attemptId: ATTEMPT })
    const second = await send({ ...PERFECT_RUN, attemptId: ATTEMPT })

    expect(first.status).toBe(201)
    expect(second.status).toBe(201)
    expect(second.body).toEqual(recorded(first.body))
    expect(await userState()).toEqual({ xp: 15, streak: 1 })
    expect((await progress()).repetitions).toBe(1)
  })

  it('a resend with other counts still returns the first answer and changes nothing', async () => {
    const first = await send({ ...PERFECT_RUN, attemptId: ATTEMPT })
    const second = await send({ mistakes: 3, pieceHints: 2, revealedMoves: 2, attemptId: ATTEMPT })

    expect(second.body).toEqual(recorded(first.body))
    expect((await userState()).xp).toBe(15)
  })

  it('two simultaneous sends of the same attemptId record it once', async () => {
    const [a, b] = await Promise.all([send({ ...PERFECT_RUN, attemptId: ATTEMPT }), send({ ...PERFECT_RUN, attemptId: ATTEMPT })])

    expect([a.status, b.status]).toEqual([201, 201])
    expect(recorded(b.body)).toEqual(recorded(a.body))
    expect((await userState()).xp).toBe(15)
    expect((await progress()).repetitions).toBe(1)
  })

  // The second run is an early practice (same day): it counts, at half XP, and leaves SM-2 alone.
  it('different attemptIds are different runs and both count', async () => {
    await send({ ...PERFECT_RUN, attemptId: ATTEMPT })
    await send({ ...PERFECT_RUN, attemptId: OTHER_ATTEMPT })

    expect((await userState()).xp).toBe(20)
    expect((await ctx.prisma.practiceSubmission.count())).toBe(2)
  })

  it('without an attemptId (a page from an older deploy) every send counts, as before', async () => {
    await send(PERFECT_RUN)
    await send(PERFECT_RUN)

    expect((await userState()).xp).toBe(20)
  })

  it('rejects an attemptId that is not a UUID → 400', async () => {
    const res = await send({ ...PERFECT_RUN, attemptId: 'not-a-uuid' })
    expect(res.status).toBe(400)
  })

  it('the same attemptId on another exercise → 409, nothing recorded', async () => {
    await send({ ...PERFECT_RUN, attemptId: ATTEMPT })
    const other = await ctx.prisma.exercise.create({
      data: { title: 'Other', type: 'PRACTICE', lessonId: (await ctx.prisma.lesson.findFirstOrThrow()).id },
    })
    const res = await request(app.getHttpServer())
      .post(`/api/progress/${other.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ ...PERFECT_RUN, attemptId: ATTEMPT })

    expect(res.status).toBe(409)
    expect((await userState()).xp).toBe(15)
  })
})
