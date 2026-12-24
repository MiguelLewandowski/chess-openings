import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { createTestApp } from './setup-app'

// The app under test is configured by the same function as production (configureApp), so a
// header or limit removed there fails here.
describe('Standard protections (e2e)', () => {
  let app: INestApplication

  beforeAll(async () => {
    app = (await createTestApp()).app
  })

  afterAll(() => app.close())

  it('sends the protection headers on every answer, errors included', async () => {
    for (const path of ['/api/health', '/api/does-not-exist']) {
      const { headers } = await request(app.getHttpServer()).get(path)

      expect(headers).toMatchObject({
        'content-security-policy': "frame-ancestors 'none'",
        'x-frame-options': 'DENY',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'strict-transport-security': 'max-age=31536000',
      })
      expect(headers).not.toHaveProperty('x-powered-by')
    }
  })

  it('refuses a JSON body over the limit with 413', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'a@chess.dev', password: 'x'.repeat(65 * 1024) })

    expect(res.status).toBe(413)
    expect(res.body).toMatchObject({ statusCode: 413 })
    expect(res.headers['x-content-type-options']).toBe('nosniff')
  })

  it('refuses a form body over the limit with 413', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .type('form')
      .send({ password: 'x'.repeat(65 * 1024) })

    expect(res.status).toBe(413)
  })

  it('takes a body near the largest one the app sends', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'a@chess.dev', password: 'x'.repeat(30 * 1024) })

    expect(res.status).toBe(401)
  })
})
