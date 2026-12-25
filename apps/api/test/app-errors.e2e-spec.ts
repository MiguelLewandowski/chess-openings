import type { INestApplication } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { Prisma } from '@prisma/client'
import request from 'supertest'
import type { AppErrorList } from '@chess-openings/domain'
import { createTestApp, resetDatabase } from './setup-app'
import { CLIENT_IP_HEADER, CLIENT_IP_SECRET_HEADER } from '../src/common/client-ip-throttler.guard'
import { getClientIpSecret, getWebOrigin } from '../src/common/env'
import type { PrismaService } from '../src/infrastructure/prisma.service'
import { PrismaAppErrorRepository } from '../src/infrastructure/repositories/prisma-app-error.repository'
import { MAILER, type DevMailer } from '../src/infrastructure/services/mailer'
import { AppErrorService } from '../src/modules/app-error/app-error.service'
import { ErrorInbox } from '../src/modules/app-error/error-inbox'
import { PrismaDataRetentionRepository } from '../src/infrastructure/repositories/prisma-data-retention.repository'

const from = (visitor: number) => ({ [CLIENT_IP_SECRET_HEADER]: getClientIpSecret(), [CLIENT_IP_HEADER]: `203.0.113.${visitor}` })

// The box, end to end: what breaks in each of the four places, the owner's list and their e-mail.
describe('error box (e2e)', () => {
  let app: INestApplication
  let prisma: PrismaService
  let inbox: ErrorInbox
  let mailer: DevMailer
  let admin: string
  let student: string
  // Another address in each test: the limit per visitor is on.
  let visitor = 0

  beforeAll(async () => {
    ;({ app, prisma } = await createTestApp(undefined, { rateLimit: true }))
    inbox = app.get(ErrorInbox, { strict: false })
    mailer = app.get<DevMailer>(MAILER, { strict: false })
  })

  beforeEach(async () => {
    visitor += 1
    await inbox.settled()
    await resetDatabase(prisma)
    mailer.outbox.length = 0
    const jwt = app.get(JwtService, { strict: false })
    const [owner, person] = await Promise.all(
      (['ADMIN', 'STUDENT'] as const).map((role) => prisma.user.create({ data: { email: `${role}@example.com`, name: role, role } })),
    )
    admin = await jwt.signAsync({ sub: owner.id, role: owner.role })
    student = await jwt.signAsync({ sub: person.id, role: person.role })
  })

  afterEach(() => jest.restoreAllMocks())
  afterAll(() => app.close())

  const http = () => request(app.getHttpServer())
  const report = (body: Record<string, unknown> = {}, headers: Record<string, string> = from(visitor)) =>
    http().post('/api/errors').set(headers).send({ origin: 'action', place: 'registerAction', kind: 'Error', message: 'boom', ...body })
  const list = async (): Promise<AppErrorList> => {
    await inbox.settled()
    return (await http().get('/api/admin/errors').set('Authorization', `Bearer ${admin}`).expect(200)).body as AppErrorList
  }

  it('keeps a failure of the API by its route, without the address nor what the person sent', async () => {
    jest.spyOn(prisma.opening, 'findFirst').mockRejectedValue(new Error('bad row for ana@example.com'))
    for (const slug of ['italiana', 'siciliana']) await http().get(`/api/openings/${slug}?ref=segredo`).expect(500)

    const { errors } = await list()
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatchObject({ origin: 'api', place: 'GET /api/openings/:slug', kind: 'Error', message: 'bad row for [e-mail]', total: 2, lately: 2, people: 1 })
    expect(JSON.stringify(await prisma.appError.findMany())).not.toMatch(/italiana|siciliana|segredo|ana@/)
  })

  it('keeps what the web reports, one line per failure, with the different people', async () => {
    await report().expect(204)
    await report().expect(204)
    await report({}, from(200)).expect(204)
    await report({ origin: 'web', place: '/lessons/[lessonId]', kind: 'TimeoutError', message: 'The operation was aborted due to timeout' }).expect(204)
    await report({ origin: 'browser', place: '/painel', stack: 'TypeError: x\n    at f (https://site.example/_next/static/chunks/a.js:1:2)', userAgent: 'Mozilla/5.0 Safari/605' }).expect(204)
    await report({ origin: 'browser', message: 'Script error.' }).expect(204)

    const { errors } = await list()
    expect(errors.map(({ origin, total, people }) => ({ origin, total, people }))).toEqual([
      { origin: 'browser', total: 1, people: 1 },
      { origin: 'web', total: 1, people: 1 },
      { origin: 'action', total: 3, people: 2 },
    ])
    expect(JSON.stringify(await prisma.appErrorPerson.findMany())).not.toContain('203.0.113')
  })

  it('takes reports only from our web server, and never as if they came from the API', async () => {
    await report({}, { [CLIENT_IP_SECRET_HEADER]: 'guess' }).expect(403)
    await report({ origin: 'api' }).expect(400)
    await report({ message: 'x'.repeat(4_001) }).expect(400)
    expect((await list()).errors).toEqual([])
  })

  it('stops listening to a visitor who reports without end', async () => {
    const answers: number[] = []
    for (let i = 0; i < 22; i++) answers.push((await report()).status)
    expect(answers.filter((status) => status === 204)).toHaveLength(20)
    expect(answers.slice(20)).toEqual([429, 429])
    expect((await list()).errors[0].total).toBe(20)
  })

  it('is for the owner only', async () => {
    await http().get('/api/admin/errors').expect(401)
    await http().get('/api/admin/errors').set('Authorization', `Bearer ${student}`).expect(403)
    await http().post('/api/admin/errors/x/solve').set('Authorization', `Bearer ${student}`).expect(403)
  })

  it('leaves the list when solved and comes back when it happens again', async () => {
    await report()
    const [{ id }] = (await list()).errors
    await http().post(`/api/admin/errors/${id}/solve`).set('Authorization', `Bearer ${admin}`).expect(204)
    await http().post('/api/admin/errors/none/solve').set('Authorization', `Bearer ${admin}`).expect(404)
    expect(await list()).toEqual({ errors: [], solved: 1 })

    await report()
    const again = await list()
    expect(again.solved).toBe(0)
    expect(again.errors[0]).toMatchObject({ id, total: 2, returnedAt: expect.any(String) as string })
  })

  it('sends one e-mail for the error, and none when it happens again', async () => {
    const service = app.get(AppErrorService, { strict: false })
    await report()
    await inbox.settled()
    expect(await service.tell()).toBe(1)
    await report()
    await inbox.settled()
    expect(await service.tell()).toBe(0)
    expect(mailer.outbox).toHaveLength(1)
    expect(mailer.outbox[0].text).toContain(`${getWebOrigin()}/admin/erros`)
  })

  it('sends one e-mail for thirty different errors, and none in the runs that follow', async () => {
    const service = app.get(AppErrorService, { strict: false })
    for (const [i, letter] of [...'abcdefghijklmnopqrstuvwxyzABCD'].entries()) await report({ kind: `Error${letter}` }, from(100 + i)).expect(204)
    await inbox.settled()
    expect(await service.tell()).toBe(30)
    await report({ kind: 'ErrorLate' })
    await inbox.settled()
    for (let i = 0; i < 5; i++) expect(await service.tell()).toBe(0)
    expect(mailer.outbox).toHaveLength(1)
  })

  it('does not make the answer wait for the write', async () => {
    jest.spyOn(prisma.opening, 'findMany').mockRejectedValue(new Error('boom'))
    let write = () => {}
    const add = jest.spyOn(app.get(PrismaAppErrorRepository, { strict: false }), 'add').mockReturnValue(new Promise((resolve) => (write = resolve)))
    await http().get('/api/openings').expect(500)
    await http().get('/api/openings').expect(500)
    write()
    await new Promise((resolve) => setTimeout(resolve, 100))
    write()
    await inbox.settled()
    expect(add).toHaveBeenCalledTimes(2)
  })

  it('a whole outage of the database is one line, whatever query met it', async () => {
    const out = (message: string, code?: string) => (code ? new Prisma.PrismaClientKnownRequestError(message, { code, clientVersion: '6' }) : new Prisma.PrismaClientInitializationError(message, '6'))
    jest.spyOn(prisma.opening, 'findMany').mockRejectedValue(out('Invalid `prisma.opening.findMany()` invocation: Server has closed the connection.', 'P1017'))
    jest.spyOn(prisma.opening, 'findFirst').mockRejectedValue(out("Can't reach database server at `db:5432`"))
    await http().get('/api/openings').expect(503)
    await http().get('/api/openings/italiana').expect(503)
    expect((await list()).errors).toMatchObject([{ place: 'database', total: 2 }])
  })

  it('forgets what was last seen before the date, and the days before it', async () => {
    const old = new Date('2026-01-01T12:00:00Z')
    const error = { origin: 'api', place: 'x', kind: 'Error', message: 'x', firstSeenAt: old }
    const kept = await prisma.appError.create({ data: { ...error, fingerprint: 'kept', lastSeenAt: new Date(), days: { create: { day: '2026-01-01', times: 1 } } } })
    await prisma.appError.create({ data: { ...error, fingerprint: 'gone', lastSeenAt: old, people: { create: { day: '2026-01-01', person: 'p' } } } })

    expect(await app.get(PrismaDataRetentionRepository, { strict: false }).forgetAppErrorsBefore(new Date('2026-06-01T12:00:00Z'))).toBe(1)
    expect((await prisma.appError.findMany()).map(({ id }) => id)).toEqual([kept.id])
    expect(await prisma.appErrorDay.count()).toBe(0)
  })

  // Last: the box is left waiting for the database, half a minute, until the app closes.
  it('answers 503 at once when the database is out, tries to write once and keeps the failure in line', async () => {
    const out = new Prisma.PrismaClientInitializationError("Can't reach database server at `db:5432`", '6')
    jest.spyOn(prisma.opening, 'findMany').mockRejectedValue(out)
    const isKnown = jest.spyOn(app.get(PrismaAppErrorRepository, { strict: false }), 'isKnown').mockRejectedValue(out)
    for (let i = 0; i < 3; i++) {
      const { body } = await http().get('/api/openings').expect(503)
      expect(body).toMatchObject({ code: 'DATABASE_UNAVAILABLE' })
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(isKnown).toHaveBeenCalledTimes(1)
  })
})
