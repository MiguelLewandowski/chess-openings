import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import type { IGameHistorySource } from '@chess-openings/domain'
import { createTestApp } from './setup-app'
import { getClientIpSecret } from '../src/common/env'
import { CLIENT_IP_HEADER, CLIENT_IP_SECRET_HEADER } from '../src/common/client-ip-throttler.guard'
import { LichessGamesSource } from '../src/infrastructure/services/lichess-games.source'
import { ChessComGamesSource } from '../src/infrastructure/services/chesscom-games.source'

// Unlike the other suites, the rate limit is the subject here, so the guard is not stubbed.
// /api/diagnosis allows 5 calls a minute per tracker.
const LIMIT = 5
const noGames: IGameHistorySource = { recentGames: async () => ({ games: [], complete: true }) }

describe('Rate limit per visitor (e2e)', () => {
  let app: INestApplication

  beforeEach(async () => {
    const ctx = await createTestApp(
      (builder) =>
        builder.overrideProvider(LichessGamesSource).useValue(noGames).overrideProvider(ChessComGamesSource).useValue(noGames),
      { rateLimit: true },
    )
    app = ctx.app
  })

  afterEach(() => app.close())

  const diagnose = (headers: Record<string, string> = {}) => {
    const req = request(app.getHttpServer()).get('/api/diagnosis?platform=lichess&username=aluno')
    for (const [name, value] of Object.entries(headers)) req.set(name, value)
    return req
  }
  const fromVisitor = (ip: string, secret = getClientIpSecret()) => ({
    [CLIENT_IP_HEADER]: ip,
    [CLIENT_IP_SECRET_HEADER]: secret,
  })

  it('with the shared secret, two visitors behind the web server do not share the limit', async () => {
    for (let i = 0; i < LIMIT; i++) expect((await diagnose(fromVisitor('203.0.113.1'))).status).toBe(200)

    expect((await diagnose(fromVisitor('203.0.113.1'))).status).toBe(429)
    expect((await diagnose(fromVisitor('203.0.113.2'))).status).toBe(200)
  })

  it('without the secret the client IP header is ignored: every call counts for the caller address', async () => {
    for (let i = 0; i < LIMIT; i++) expect((await diagnose({ [CLIENT_IP_HEADER]: `198.51.100.${i}` })).status).toBe(200)

    expect((await diagnose({ [CLIENT_IP_HEADER]: '198.51.100.99' })).status).toBe(429)
  })

  it('asking which course a code opens has the limit of redeeming one: 5 a minute', async () => {
    const preview = () => {
      const req = request(app.getHttpServer()).post('/api/access/preview').send({ code: 'ZZZZ-ZZZZ-ZZZZ' })
      for (const [name, value] of Object.entries(fromVisitor('203.0.113.9'))) req.set(name, value)
      return req
    }
    for (let i = 0; i < 5; i++) expect((await preview()).status).toBe(404)
    expect((await preview()).status).toBe(429)
  })

  // The share card and the link preview read the diagnosis already computed: they must not
  // spend the visitor's 5 diagnoses a minute, nor call the platforms.
  const cached = (headers: Record<string, string> = {}, username = 'aluno') => {
    const req = request(app.getHttpServer()).get(`/api/diagnosis/cached?platform=lichess&username=${username}`)
    for (const [name, value] of Object.entries(headers)) req.set(name, value)
    return req
  }
  const fromWebServer = () => ({ [CLIENT_IP_SECRET_HEADER]: getClientIpSecret() })

  // Every card comes from the web server's own address, so even the baseline 120 a minute
  // would be shared by all visitors: the cached read skips the limit altogether.
  it('after one diagnosis, cached reads by the web server are never throttled (beyond the baseline 120)', async () => {
    expect((await diagnose(fromVisitor('203.0.113.7'))).status).toBe(200)

    const statuses: number[] = []
    for (let i = 0; i < 125; i++) statuses.push((await cached(fromWebServer())).status)

    expect(statuses.filter((status) => status !== 200)).toEqual([])
    expect((await cached(fromWebServer())).body).toMatchObject({ platform: 'lichess', username: 'aluno', gamesAnalyzed: 0 })
  })

  it('the cached read is 404 when nothing was computed, and refused without the secret', async () => {
    expect((await cached(fromWebServer(), 'ninguem')).status).toBe(404)
    expect((await cached()).status).toBe(403)
    expect((await cached({ [CLIENT_IP_SECRET_HEADER]: 'chute' })).status).toBe(403)
  })

  it('a wrong secret is ignored too', async () => {
    for (let i = 0; i < LIMIT; i++) expect((await diagnose(fromVisitor(`198.51.100.${i}`, 'chute'))).status).toBe(200)

    expect((await diagnose(fromVisitor('198.51.100.99', 'chute'))).status).toBe(429)
  })

  // A link shared days later: the API restarted, nothing is in memory. The card's server asks
  // for the full diagnosis on its own path, with a budget of its own (20 a minute in total, so
  // preview robots cannot hammer the platforms) that never touches the visitors' limit.
  const forCard = (headers: Record<string, string> = {}, username = 'aluno') => {
    const req = request(app.getHttpServer()).get(`/api/diagnosis/for-card?platform=lichess&username=${username}`)
    for (const [name, value] of Object.entries(headers)) req.set(name, value)
    return req
  }
  const CARD_BUDGET = 20

  it('the card path computes a diagnosis nobody ran yet, and is refused without the secret', async () => {
    const res = await forCard(fromWebServer(), 'novato')
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ platform: 'lichess', username: 'novato', gamesAnalyzed: 0 })

    expect((await forCard({}, 'novato')).status).toBe(403)
    expect((await forCard({ [CLIENT_IP_SECRET_HEADER]: 'chute' }, 'novato')).status).toBe(403)
  })

  it('the card path does not spend the public limit of the address it comes from', async () => {
    for (let i = 0; i < CARD_BUDGET; i++) expect((await forCard(fromWebServer(), `jogador${i}`)).status).toBe(200)

    // Same caller address, no visitor header: the public 5 a minute are all still there.
    for (let i = 0; i < LIMIT; i++) expect((await diagnose()).status).toBe(200)
  })

  it('past 20 computations a minute the card path answers 429, but what is in memory still comes back', async () => {
    for (let i = 0; i < CARD_BUDGET; i++) expect((await forCard(fromWebServer(), `jogador${i}`)).status).toBe(200)

    const over = await forCard(fromWebServer(), 'mais_um')
    expect(over.status).toBe(429)
    expect(over.body).toMatchObject({ code: 'CARD_BUDGET_EXHAUSTED' })
    // Already computed: served from memory, no budget needed.
    expect((await forCard(fromWebServer(), 'jogador0')).status).toBe(200)
  })

  it('a diagnosis the card path computed is then in the cached read', async () => {
    expect((await forCard(fromWebServer(), 'previa')).status).toBe(200)
    expect((await cached(fromWebServer(), 'previa')).status).toBe(200)
  })

  // Each call may send an e-mail: 3 per 15 minutes per visitor, the tightest limit in the API.
  it('forgot-password allows 3 requests per visitor, then answers 429', async () => {
    const ask = () =>
      request(app.getHttpServer())
        .post('/api/auth/forgot-password')
        .set(fromVisitor('203.0.113.7'))
        .send({ email: 'ninguem@example.com' })

    for (let i = 0; i < 3; i++) expect((await ask()).status).toBe(202)
    expect((await ask()).status).toBe(429)
  })
})
