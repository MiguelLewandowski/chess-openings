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
})
