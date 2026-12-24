import request from 'supertest'
import type { INestApplication } from '@nestjs/common'
import { IngestStudy } from '@chess-openings/domain'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'

const COURSE = 'defesa-do-professor'
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQ'
const OFFER = {
  authorName: 'Professor Exemplo',
  authorPhoto: PHOTO,
  authorBio: 'Ensina xadrez.',
  authorLinks: ['https://exemplo.com/professor'],
  buyUrl: 'https://loja.exemplo.com/curso',
  priceText: 'R$ 10',
}
const PGN = ['Um', 'Dois', 'Tres']
  .map((title) => `[Event "${title}"]\n[StudyName "Defesa do Professor"]\n[ChapterName "${title}"]\n[Orientation "black"]\n\n1. e4 c5 2. Nf3 d6 {Plano: jogar ...a6.} *\n`)
  .join('\n')

describe('Course offer (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let admin: string
  let student: string

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    await importCourse()
    await ctx.prisma.opening.updateMany({ data: { status: 'PUBLISHED', freeLessonCount: 1 } })
    student = await account('aluno@example.com')
    await account('dono@example.com')
    await ctx.prisma.user.update({ where: { email: 'dono@example.com' }, data: { role: 'ADMIN' } })
    admin = (await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'dono@example.com', password: 'securepass123' })).body.token
    // Three password hashes: slow on a busy machine.
  }, 20_000)

  afterAll(() => app.close())

  const importCourse = () =>
    new IngestStudy(new PgnParserService(), { getEvaluationsBatch: async () => ({}) }, { generateExplanationsBatch: async () => ({}) }, app.get(PrismaContentRepository)).execute(PGN, {
      useAuthorComments: true,
      authored: true,
    })
  const account = async (email: string): Promise<string> =>
    (await request(app.getHttpServer()).post('/api/auth/register').send({ email, password: 'securepass123', name: 'Conta' })).body.token
  const get = (path: string, token?: string) => request(app.getHttpServer()).get(path).set(token ? { Authorization: `Bearer ${token}` } : {})
  const put = (path: string, body: object, token = admin) => request(app.getHttpServer()).put(path).set('Authorization', `Bearer ${token}`).send(body)
  const lessons = () => ctx.prisma.lesson.findMany({ orderBy: { order: 'asc' } })

  it('shows the author and the sale on the course page, for whoever opens it', async () => {
    await put(`/api/admin/courses/${COURSE}/offer`, OFFER).expect(200)
    const { body } = await get(`/api/openings/${COURSE}`).expect(200)
    expect(body.offer).toEqual({
      author: { name: 'Professor Exemplo', photo: PHOTO, bio: 'Ensina xadrez.', links: ['https://exemplo.com/professor'] },
      buyUrl: 'https://loja.exemplo.com/curso',
      priceText: 'R$ 10',
    })
  })

  it('tells where to buy in the refusal of a locked lesson', async () => {
    const [, second] = await lessons()
    const before = await get(`/api/lessons/${second.id}`, student).expect(403)
    expect(before.body.course.offer).toBeNull()
    await put(`/api/admin/courses/${COURSE}/offer`, OFFER).expect(200)
    const { body } = await get(`/api/lessons/${second.id}`, student).expect(403)
    expect(body).toMatchObject({ code: 'COURSE_LOCKED', course: { slug: COURSE, offer: { buyUrl: OFFER.buyUrl, priceText: 'R$ 10' } } })
  })

  it('a course without an offer has none, and clearing every field takes it away', async () => {
    expect((await get(`/api/openings/${COURSE}`)).body.offer).toBeNull()
    await put(`/api/admin/courses/${COURSE}/offer`, OFFER).expect(200)
    await put(`/api/admin/courses/${COURSE}/offer`, { authorName: '', authorPhoto: '', buyUrl: '', priceText: '' }).expect(200)
    expect((await get(`/api/openings/${COURSE}`)).body.offer).toBeNull()
  })

  it('refuses what is not an https address or a small picture, and what would not show', async () => {
    const refused = [
      { buyUrl: 'http://loja.exemplo.com' },
      { buyUrl: 'javascript:alert(1)' },
      { authorName: 'Professor Exemplo', authorLinks: ['javascript:alert(1)'] },
      { authorName: 'Professor Exemplo', authorPhoto: 'https://exemplo.com/foto.jpg' },
      { authorName: 'Professor Exemplo', authorPhoto: 'data:image/svg+xml;base64,AAAA' },
      { priceText: 'R$ 10' },
      { authorPhoto: PHOTO },
    ]
    for (const body of refused) await put(`/api/admin/courses/${COURSE}/offer`, body).expect(400)
    expect(await ctx.prisma.courseOffer.count()).toBe(0)
  })

  it('keeps the video of a lesson, and the offer, when the course is imported again', async () => {
    const [first] = await lessons()
    await put(`/api/admin/courses/${COURSE}/offer`, OFFER).expect(200)
    await put(`/api/admin/courses/lessons/${first.id}/video`, { videoUrl: 'https://video.exemplo.com/1' }).expect(204)
    expect((await get(`/api/lessons/${first.id}`, student).expect(200)).body.videoUrl).toBe('https://video.exemplo.com/1')

    await importCourse()
    const after = await lessons()
    expect(after.map((lesson) => lesson.videoUrl)).toEqual(['https://video.exemplo.com/1', null, null])
    expect((await get(`/api/openings/${COURSE}`)).body.offer.author.name).toBe('Professor Exemplo')

    const { body } = await get(`/api/admin/courses/${COURSE}/offer`, admin).expect(200)
    expect(body.lessons[0]).toEqual({ id: after[0].id, title: 'Um', videoUrl: 'https://video.exemplo.com/1' })
    await put(`/api/admin/courses/lessons/${after[0].id}/video`, { videoUrl: '' }).expect(204)
    expect((await lessons())[0].videoUrl).toBeNull()
  })

  it('only an admin edits it, and only a course and a lesson that exist', async () => {
    const [first] = await lessons()
    await put(`/api/admin/courses/${COURSE}/offer`, OFFER, student).expect(403)
    await put(`/api/admin/courses/lessons/${first.id}/video`, { videoUrl: 'https://video.exemplo.com/1' }, student).expect(403)
    await get(`/api/admin/courses/${COURSE}/offer`, student).expect(403)
    await put('/api/admin/courses/nao-existe/offer', OFFER).expect(404)
    await get('/api/admin/courses/nao-existe/offer', admin).expect(404)
    await put('/api/admin/courses/lessons/nao-existe/video', { videoUrl: 'https://video.exemplo.com/1' }).expect(404)
  })
})
