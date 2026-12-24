import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { CatalogCache } from '../src/infrastructure/catalog.cache'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

describe('CatalogCache', () => {
  it('shares one read among those who arrive together, until it is cleared', async () => {
    const cache = new CatalogCache()
    let reads = 0
    const read = () => cache.remember('openings', async () => ++reads)

    expect(await Promise.all([read(), read()])).toEqual([1, 1])
    cache.clear()
    expect(await read()).toBe(2)
  })

  it('does not keep a failed read', async () => {
    const cache = new CatalogCache()
    await expect(cache.remember('covers', () => Promise.reject(new Error('down')))).rejects.toThrow('down')
    expect(await cache.remember('covers', async () => 'ok')).toBe('ok')
  })
})

describe('The catalog kept in memory (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let cache: CatalogCache
  let openingId: string
  let admin: string

  beforeAll(async () => {
    cache = new CatalogCache()
    ctx = await createTestApp((builder) => builder.overrideProvider(CatalogCache).useValue(cache))
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    cache.clear()
    const opening = await ctx.prisma.opening.create({
      data: {
        name: 'Defesa Siciliana',
        slug: 'defesa-siciliana',
        styleTags: [],
        lessons: {
          create: { title: 'Lição 1', order: 1, exercises: { create: { title: 'Teoria', type: 'THEORY', moves: { create: { san: 'e4', fen: 'after-e4' } } } } },
        },
      },
    })
    openingId = opening.id
    const user = { email: 'admin@example.com', password: 'securepass123', name: 'Admin' }
    await request(app.getHttpServer()).post('/api/auth/register').send(user)
    await ctx.prisma.user.update({ where: { email: user.email }, data: { role: 'ADMIN' } })
    admin = `Bearer ${(await request(app.getHttpServer()).post('/api/auth/login').send(user)).body.token}`
  })

  afterAll(() => app.close())

  const catalog = async (auth?: string) => {
    const req = request(app.getHttpServer()).get('/api/openings')
    return (await (auth ? req.set('Authorization', auth) : req)).body
  }
  const covers = async () => (await request(app.getHttpServer()).get('/api/openings/covers')).body

  it('answers from memory, but what is of each student is read every time', async () => {
    expect((await catalog(admin))[0]).toMatchObject({ name: 'Defesa Siciliana', access: { granted: false } })
    await ctx.prisma.opening.updateMany({ data: { name: 'Outro nome' } })
    const { id: userId } = await ctx.prisma.user.findFirstOrThrow()
    await ctx.prisma.courseAccess.create({ data: { userId, course: 'defesa-siciliana', source: 'ADMIN' } })

    expect((await catalog(admin))[0]).toMatchObject({ name: 'Defesa Siciliana', access: { granted: true } })
    expect((await catalog())[0]).toMatchObject({ access: { granted: false } })
  })

  it('shows a change of access at once', async () => {
    expect((await catalog())[0].access.mode).toBe('FREE')
    expect(await covers()).toHaveLength(1)
    await request(app.getHttpServer())
      .patch('/api/admin/courses/defesa-siciliana/access')
      .set('Authorization', admin)
      .send({ mode: 'PAID', freeLessonCount: 0 })
      .expect(200)

    expect((await catalog())[0].access).toMatchObject({ mode: 'PAID', freeLessonCount: 0 })
    expect(await covers()).toEqual([])
  })

  it('drops a deleted course at once', async () => {
    expect(await catalog()).toHaveLength(1)
    await request(app.getHttpServer()).delete(`/api/openings/${openingId}`).set('Authorization', admin).expect(204)
    expect(await catalog()).toEqual([])
  })
})
