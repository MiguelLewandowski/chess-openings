import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { getClientIpSecret } from '../src/common/env'
import { CLIENT_IP_HEADER, CLIENT_IP_SECRET_HEADER } from '../src/common/client-ip-throttler.guard'

// The rate limit is the subject, so the guard is not stubbed. /api/events allows 10 a minute.
describe('Events rate limit (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication

  beforeAll(async () => {
    ctx = await createTestApp(undefined, { rateLimit: true })
    app = ctx.app
    await resetDatabase(ctx.prisma)
  })

  afterAll(() => app.close())

  it('answers 429 after 10 events a minute from one visitor', async () => {
    const statuses: number[] = []
    for (let i = 0; i < 11; i++) {
      const res = await request(app.getHttpServer())
        .post('/api/events')
        .set(CLIENT_IP_HEADER, '203.0.113.50')
        .set(CLIENT_IP_SECRET_HEADER, getClientIpSecret())
        .send({ type: 'visit', userAgent: 'Mozilla/5.0 Chrome/131.0' })
      statuses.push(res.status)
    }
    expect(statuses.slice(0, 10).every((status) => status === 204)).toBe(true)
    expect(statuses[10]).toBe(429)
  })
})
