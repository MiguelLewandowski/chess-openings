import request from 'supertest'
import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { COORD_DAILY_XP_CAP, WARMUP_XP, buildCoordinateRound, buildWarmupRound, type CoordinateAnswer, type TrailProgress } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const warmup = (misses = 0): CoordinateAnswer[] => buildWarmupRound(() => 0.4).map((question) => ({ question, answer: question.target, ms: 2500, misses }))
const full = (): CoordinateAnswer[] =>
  buildCoordinateRound(() => 0.4).map((question) => ({
    question,
    answer: question.kind === 'square' ? question.target : question.kind === 'file' ? `${question.target}2` : `b${question.target}`,
    ms: 1200,
  }))

describe('CoordinatesController (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let auth: string
  let userId: string

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    const register = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'coords@example.com', password: 'securepass123', name: 'Coords' })
    auth = `Bearer ${register.body.token}`
    userId = (await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'coords@example.com' } })).id
  })

  afterAll(() => app.close())

  const send = (body: object) => request(app.getHttpServer()).post('/api/coordinates/rounds').set('Authorization', auth).send(body)

  it('POST /api/coordinates/rounds without a token → 401', () => request(app.getHttpServer()).post('/api/coordinates/rounds').send({}).expect(401))

  it('finishes the warmup with misses, pays its small XP and ticks the trail step', async () => {
    const roundId = randomUUID()
    const res = await send({ roundId, kind: 'warmup', mode: 'find', side: 'white', answers: warmup(3) }).expect(200)
    expect(res.body).toMatchObject({ kind: 'warmup', correct: 0, total: 5, xpEarned: WARMUP_XP, dailyCapReached: false })

    const user = await ctx.prisma.user.findUniqueOrThrow({ where: { id: userId } })
    expect(user.xp).toBe(WARMUP_XP)
    expect(user.streak).toBe(1)

    const trail: TrailProgress = (await request(app.getHttpServer()).get('/api/trail').set('Authorization', auth).expect(200)).body
    expect(trail.phases[0].steps.find((s) => s.key === 'read-board')).toMatchObject({ done: true, current: 1, target: 1, to: { kind: 'coordinates' } })
    expect(trail.started).toBe(true)
  })

  it('answers a resend of the same round with the first result, without paying twice', async () => {
    const body = { roundId: randomUUID(), kind: 'full', mode: 'find', side: 'black', answers: full() }
    const first = await send(body).expect(200)
    const again = await send(body).expect(200)
    expect(again.body).toMatchObject({ correct: first.body.correct, xpEarned: first.body.xpEarned })
    expect(await ctx.prisma.coordinateRound.count({ where: { userId } })).toBe(1)
    expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id: userId } })).xp).toBe(first.body.xpEarned)
  })

  it('grades a full round again on the server and stops paying at the daily cap', async () => {
    let paid = 0
    for (let i = 0; i < 4; i++) {
      const res = await send({ roundId: randomUUID(), kind: 'full', mode: 'find', side: 'white', answers: full() }).expect(200)
      expect(res.body).toMatchObject({ correct: 10, total: 10, bestCombo: 10 })
      paid += res.body.xpEarned
    }
    expect(paid).toBe(COORD_DAILY_XP_CAP)
  })

  it('says on a resend that the daily cap cut the round, as the first answer did', async () => {
    for (let i = 0; i < 2; i++) await send({ roundId: randomUUID(), kind: 'full', mode: 'find', side: 'white', answers: full() }).expect(200)
    const body = { roundId: randomUUID(), kind: 'full', mode: 'find', side: 'white', answers: full() }
    const first = await send(body).expect(200)
    expect(first.body).toMatchObject({ xpEarned: 1, dailyCapReached: true })
    const again = await send(body).expect(200)
    expect(again.body).toMatchObject({ xpEarned: 1, dailyCapReached: true })
    const warm = { roundId: randomUUID(), kind: 'warmup', mode: 'find', side: 'white', answers: warmup() }
    await send(warm).expect(200)
    expect((await send(warm).expect(200)).body).toMatchObject({ xpEarned: 0, dailyCapReached: true })
  })

  it('keeps the rounds of a guest who signs in to an existing account', async () => {
    const guest = await request(app.getHttpServer()).post('/api/auth/guest').expect(201)
    await request(app.getHttpServer())
      .post('/api/coordinates/rounds')
      .set('Authorization', `Bearer ${guest.body.token}`)
      .send({ roundId: randomUUID(), kind: 'warmup', mode: 'find', side: 'white', answers: warmup() })
      .expect(200)
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Authorization', `Bearer ${guest.body.token}`)
      .send({ email: 'coords@example.com', password: 'securepass123' })
      .expect(200)
    expect(await ctx.prisma.coordinateRound.count({ where: { userId } })).toBe(1)
    const trail: TrailProgress = (await request(app.getHttpServer()).get('/api/trail').set('Authorization', auth).expect(200)).body
    expect(trail.phases[0].steps.find((s) => s.key === 'read-board')).toMatchObject({ done: true })
  })

  it('refuses a round the app could not have played', async () => {
    await send({ roundId: randomUUID(), kind: 'warmup', mode: 'find', side: 'white', answers: warmup().slice(1) }).expect(400)
    const wrongOrder = full().reverse()
    await send({ roundId: randomUUID(), kind: 'full', mode: 'find', side: 'white', answers: wrongOrder }).expect(400)
    await send({ roundId: randomUUID(), kind: 'full', mode: 'find', side: 'white', answers: [{ question: { kind: 'square', target: 'z9' }, answer: 'a1', ms: 1 }] }).expect(400)
    await send({ roundId: 'not-a-uuid', kind: 'warmup', mode: 'find', side: 'white', answers: warmup() }).expect(400)
    // An answer without its question is a bad request, not a server error.
    await send({ roundId: randomUUID(), kind: 'warmup', mode: 'find', side: 'white', answers: [{ answer: 'a1', ms: 900 }] }).expect(400)
    expect(await ctx.prisma.coordinateRound.count({ where: { userId } })).toBe(0)
  })

  it('GET /api/coordinates/overview lists the rounds, newest first', async () => {
    await send({ roundId: randomUUID(), kind: 'warmup', mode: 'find', side: 'white', answers: warmup() }).expect(200)
    await send({ roundId: randomUUID(), kind: 'full', mode: 'name', side: 'black', answers: full().map((a) => ({ ...a, answer: a.question.target })) }).expect(200)
    const res = await request(app.getHttpServer()).get('/api/coordinates/overview').set('Authorization', auth).expect(200)
    expect(res.body.rounds).toBe(2)
    expect(res.body.recent.map((r: { kind: string }) => r.kind)).toEqual(['full', 'warmup'])
    expect(res.body.recent[0]).toMatchObject({ mode: 'name', side: 'black', correct: 10, total: 10 })
  })
})
