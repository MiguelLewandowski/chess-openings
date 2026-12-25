import { createHmac } from 'crypto'
import request from 'supertest'
import { CONTACT_EMAIL, type MailMessage } from '@chess-openings/domain'
import { MAILER } from '../src/infrastructure/services/mailer'
import { RetentionService } from '../src/modules/retention/retention.service'
import { SaleScheduler } from '../src/modules/sale/sale.scheduler'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const COURSE = 'defesa-siciliana'
const HOTTOK = 'hottok-de-teste'
const KIWIFY = 'kiwify-token-de-teste'
const BUYER = 'comprador@example.com'

// Built from the field table of Hotmart's documentation (webhook 2.0.0).
const hotmartBody = (event: string, status: string, over: { transaction?: string; product?: unknown; buyer?: unknown } = {}) => ({
  id: '7c1a1f0e-0000-4000-8000-000000000001',
  creation_date: 1766570000000,
  event,
  version: '2.0.0',
  data: {
    product: over.product === undefined ? { id: 213344, ucode: 'fb056612-bcc6-4217-9e6d-2a5d1110ac2f', name: 'Curso do Professor Exemplo' } : over.product,
    buyer: over.buyer === undefined ? { email: BUYER, name: 'Comprador Exemplo' } : over.buyer,
    purchase: { transaction: over.transaction ?? 'HP17715690036014', status, origin: { src: 'casaphilidor', sck: 'casaphilidor_licao' } },
  },
})

// Built from Kiwify's documentation; Product and Customer, from its test notice as integrators publish it.
const kiwifyBody = (type: string, status: string, over: Record<string, unknown> = {}) => ({
  order_id: '9b1c2d3e-0000-4000-8000-000000000001',
  order_status: status,
  webhook_event_type: type,
  Product: { product_id: 'prod-1', product_name: 'Curso do Professor Exemplo' },
  Customer: { email: BUYER },
  ...over,
})

describe('Sale notices (e2e)', () => {
  let ctx: TestContext
  let outbox: MailMessage[]
  let admin: string

  const http = () => request(ctx.app.getHttpServer())
  const hotmart = (body: object, token: string | null = HOTTOK) => {
    const call = http().post('/api/sale-notices/hotmart')
    return (token === null ? call : call.set('X-HOTMART-HOTTOK', token)).send(body)
  }
  const kiwify = (body: object | string, signature?: string) => {
    const text = typeof body === 'string' ? body : JSON.stringify(body)
    return http()
      .post('/api/sale-notices/kiwify')
      .query({ signature: signature ?? createHmac('sha1', KIWIFY).update(text).digest('hex') })
      .set('Content-Type', 'application/json')
      .send(text)
  }
  const sales = async () => (await http().get('/api/admin/sales').set('Authorization', `Bearer ${admin}`).expect(200)).body
  const link = (platform: string, productId: string, course = COURSE) =>
    http().put('/api/admin/sales/products').set('Authorization', `Bearer ${admin}`).send({ platform, productId, course })
  const sendCode = (body: object) => http().post('/api/admin/sales/send-code').set('Authorization', `Bearer ${admin}`).send(body)
  // The e-mail leaves after the answer.
  const mails = async (count: number) => {
    for (let i = 0; i < 100 && outbox.length < count; i++) await new Promise((resolve) => setTimeout(resolve, 20))
    return outbox
  }
  // Long enough for what happens after the answer to end.
  const quiet = () => new Promise((resolve) => setTimeout(resolve, 300))
  const tried = async (send: jest.SpyInstance, count: number) => {
    for (let i = 0; i < 250 && send.mock.calls.length < count; i++) await new Promise((resolve) => setTimeout(resolve, 20))
    await quiet()
  }
  const mailer = () => ctx.app.get<{ send: (mail: MailMessage) => Promise<void> }>(MAILER, { strict: false })
  const register = async (email: string) => (await http().post('/api/auth/register').send({ email, password: 'securepass123' }).expect(201)).body.token as string
  const redeem = (token: string, code: string) => http().post('/api/access/redeem').set('Authorization', `Bearer ${token}`).send({ code })

  beforeAll(async () => {
    ctx = await createTestApp()
    outbox = ctx.app.get<{ outbox: MailMessage[] }>(MAILER, { strict: false }).outbox
    await resetDatabase(ctx.prisma)
    await register('dono@example.com')
    await ctx.prisma.user.update({ where: { email: 'dono@example.com' }, data: { role: 'ADMIN' } })
    admin = (await http().post('/api/auth/login').send({ email: 'dono@example.com', password: 'securepass123' })).body.token
  }, 30_000)

  beforeEach(async () => {
    process.env.HOTMART_WEBHOOK_TOKEN = HOTTOK
    process.env.KIWIFY_WEBHOOK_TOKEN = KIWIFY
    outbox.length = 0
    await ctx.prisma.courseSale.deleteMany()
    await ctx.prisma.courseProduct.deleteMany()
    await ctx.prisma.courseAccess.deleteMany()
    await ctx.prisma.accessCode.deleteMany()
    await ctx.prisma.opening.deleteMany()
    await ctx.prisma.opening.create({ data: { slug: COURSE, name: 'Defesa Siciliana', accessMode: 'PAID', status: 'PUBLISHED' } })
    await ctx.prisma.courseProduct.createMany({
      data: [
        { platform: 'HOTMART', productId: '213344', course: COURSE },
        { platform: 'KIWIFY', productId: 'prod-1', course: COURSE },
      ],
    })
  })

  // An e-mail of one test must not fall in the next one's outbox.
  afterEach(quiet)

  afterAll(async () => {
    delete process.env.HOTMART_WEBHOOK_TOKEN
    delete process.env.KIWIFY_WEBHOOK_TOKEN
    await ctx.app.close()
  })

  it('without the secret the address does not exist', async () => {
    delete process.env.HOTMART_WEBHOOK_TOKEN
    process.env.KIWIFY_WEBHOOK_TOKEN = ' '
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED')).expect(404)
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED'), '').expect(404)
    await kiwify(kiwifyBody('order_approved', 'paid'), createHmac('sha1', '').update('').digest('hex')).expect(404)
    expect((await sales()).platforms).toMatchObject([{ platform: 'HOTMART', ready: false }, { platform: 'KIWIFY', ready: false }])
  })

  describe('the address to paste in the platform', () => {
    const NAMES = ['NODE_ENV', 'PUBLIC_API_URL', 'RAILWAY_PUBLIC_DOMAIN'] as const
    const before = NAMES.map((name) => [name, process.env[name]] as const)
    const inProduction = async (env: Partial<Record<(typeof NAMES)[number], string>>) => {
      for (const name of NAMES) delete process.env[name]
      Object.assign(process.env, { NODE_ENV: 'production', ...env })
      return (await sales()).platforms.map(({ noticeUrl }: { noticeUrl: string | null }) => noticeUrl)
    }

    afterEach(() => {
      for (const [name, value] of before) {
        if (value === undefined) delete process.env[name]
        else process.env[name] = value
      }
    })

    it.each([
      ['the public domain Railway names', { RAILWAY_PUBLIC_DOMAIN: 'api.example.com' }],
      ['the address set by hand, before it', { PUBLIC_API_URL: 'https://api.example.com/api/', RAILWAY_PUBLIC_DOMAIN: 'outra.example.com' }],
    ])('is on %s', async (_, env) => {
      expect(await inProduction(env)).toEqual(['https://api.example.com/api/sale-notices/hotmart', 'https://api.example.com/api/sale-notices/kiwify'])
    })

    it.each([
      ['nothing says it', {}],
      ['it is of the private network', { PUBLIC_API_URL: 'http://api.railway.internal:3001/api' }],
      ['it is not an address', { PUBLIC_API_URL: 'api' }],
    ])('is missing, and never wrong, when %s', async (_, env) => {
      expect(await inProduction(env)).toEqual([null, null])
    })
  })

  it('refuses a notice the platform did not send', async () => {
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED'), 'outro').expect(401)
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED'), null).expect(401)
    await kiwify(kiwifyBody('order_approved', 'paid'), 'a'.repeat(40)).expect(401)
    // Signed for another body.
    const signature = createHmac('sha1', KIWIFY).update(JSON.stringify(kiwifyBody('order_refunded', 'refunded'))).digest('hex')
    await kiwify(kiwifyBody('order_approved', 'paid'), signature).expect(401)
    expect(await ctx.prisma.courseSale.count()).toBe(0)
  })

  it("checks the signature of Kiwify's own example over the exact bytes", async () => {
    const body = '{"order_id":"9b1c2d3e-0000-4000-8000-000000000001","order_status":"paid","webhook_event_type":"order_approved"}'
    // The signature is right; the example has no product, so it is refused, not guessed.
    const refused = await kiwify(body, 'bf18f352a4f981b91dfa3f6d8742a81080ab8c86').expect(422)
    expect(refused.body.code).toBe('NOTICE_UNREADABLE')
    await kiwify(body.replace('{', '{ '), 'bf18f352a4f981b91dfa3f6d8742a81080ab8c86').expect(401)
  })

  it.each([
    ['Hotmart', () => hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED')), () => hotmart(hotmartBody('PURCHASE_REFUNDED', 'REFUNDED'))],
    ['Kiwify', () => kiwify(kiwifyBody('order_approved', 'paid')), () => kiwify(kiwifyBody('chargeback', 'chargedback'))],
  ])('%s: a purchase e-mails a link that opens the course, and a refund takes it back', async (_, approve, refund) => {
    await approve().expect(200)
    const [mail] = await mails(1)
    expect(mail.to).toBe(BUYER)
    const code = /\/resgatar\/([\w-]+)/.exec(mail.text)?.[1] ?? ''

    // Another account than the e-mail of the purchase: the code is what counts.
    const student = await register(`aluno-${_}@example.com`)
    await redeem(student, code).expect(201)
    expect((await sales()).sales).toMatchObject([{ status: 'APPROVED', course: COURSE, code, email: BUYER, redeemed: true, emailedAt: expect.any(String) }])

    await refund().expect(200)
    expect(await ctx.prisma.courseAccess.count()).toBe(0)
    // The old link says the purchase was refunded, not that the code expired, with or without an account.
    expect((await redeem(student, code).expect(410)).body.code).toBe('ACCESS_CODE_REFUNDED')
    expect((await http().post('/api/access/preview').send({ code }).expect(200)).body.status).toBe('refunded')
    expect(await sales()).toMatchObject({ sales: [{ status: 'REVERSED', email: null }], waiting: 0, month: { sales: 1, refunds: 1, kept: 0 } })
  })

  it('the same notice many times, even at once, makes one code', async () => {
    await Promise.all(Array.from({ length: 5 }, () => hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED')).expect(200)))
    await hotmart(hotmartBody('PURCHASE_COMPLETE', 'COMPLETE')).expect(200)
    expect(await ctx.prisma.accessCode.count()).toBe(1)
    expect(await ctx.prisma.courseSale.count()).toBe(1)
  })

  it('a refund that arrives before the approval wins', async () => {
    await hotmart(hotmartBody('PURCHASE_REFUNDED', 'REFUNDED')).expect(200)
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED')).expect(200)
    expect(await ctx.prisma.accessCode.count()).toBe(0)
    expect((await sales()).sales).toMatchObject([{ status: 'REVERSED', code: null, email: null }])
    expect(outbox).toHaveLength(0)
  })

  it('a refund takes only the access its own code gave', async () => {
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED')).expect(200)
    const other = await register('presenteado@example.com')
    await http().put('/api/admin/course-access').set('Authorization', `Bearer ${admin}`).send({ email: 'presenteado@example.com', course: COURSE }).expect(200)
    const { code } = (await sales()).sales[0]
    await redeem(other, code)
    await hotmart(hotmartBody('PURCHASE_CHARGEBACK', 'CHARGEBACK')).expect(200)
    expect(await ctx.prisma.courseAccess.count()).toBe(1)
  })

  it('answers 200 to what is not a sale, and records nothing', async () => {
    await hotmart(hotmartBody('PURCHASE_BILLET_PRINTED', 'PRINTED_BILLET')).expect(200)
    await hotmart(hotmartBody('PURCHASE_PROTEST', 'DISPUTE')).expect(200)
    await hotmart(hotmartBody('PURCHASE_REFUNDED', 'PARTIALLY_REFUNDED')).expect(200)
    await kiwify(kiwifyBody('pix_created', 'waiting_payment')).expect(200)
    await kiwify({ checkout_link: 'abc' }).expect(200)
    expect(await ctx.prisma.courseSale.count()).toBe(0)
  })

  it('refuses a notice with a needed field missing or strange', async () => {
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'WAITING_PAYMENT')).expect(422)
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED', { product: { name: 'sem número' } })).expect(422)
    await hotmart({ ...hotmartBody('PURCHASE_APPROVED', 'APPROVED'), version: '1.0.0' }).expect(422)
    await kiwify(kiwifyBody('order_approved', 'paid', { Product: { sku: 'prod-1' } })).expect(422)
    await kiwify(kiwifyBody('order_approved', 'refunded')).expect(422)
    expect(await ctx.prisma.courseSale.count()).toBe(0)
  })

  it("reads Kiwify's product by either of its names", async () => {
    await kiwify(kiwifyBody('order_approved', 'paid', { order_id: 'K1' })).expect(200)
    await kiwify(kiwifyBody('order_approved', 'paid', { order_id: 'K2', Product: { id: 'prod-1' } })).expect(200)
    expect((await sales()).sales).toMatchObject([{ productId: 'prod-1', course: COURSE }, { productId: 'prod-1', course: COURSE }])
  })

  it('tells the house once an hour about a notice it could not read, with names and no values', async () => {
    // Other tests sent unreadable notices too: this one is two hours later.
    jest.useFakeTimers({ now: Date.now() + 2 * 60 * 60 * 1000, doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    const body = kiwifyBody('order_approved', 'paid', { Product: { sku: 'segredo-do-produto' }, [BUYER]: 1 })
    await kiwify(body, 'a'.repeat(40)).expect(401)
    await kiwify(body).expect(422)
    await kiwify(body).expect(422)
    await quiet()
    jest.useRealTimers()
    expect(outbox).toMatchObject([{ to: CONTACT_EMAIL, subject: 'Um aviso da Kiwify não foi lido' }])
    expect(outbox[0].text).toContain('order_id, order_status, webhook_event_type, Product.sku, Customer.email.')
    expect(outbox[0].text).not.toMatch(/segredo-do-produto|comprador@example/)
  })

  it('three notices at the same time send one e-mail', async () => {
    const send = jest.spyOn(mailer(), 'send').mockImplementation(async (mail) => {
      await new Promise((resolve) => setTimeout(resolve, 100))
      outbox.push(mail)
    })
    await Promise.all(Array.from({ length: 3 }, () => hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED')).expect(200)))
    await tried(send, 1)
    await hotmart(hotmartBody('PURCHASE_COMPLETE', 'COMPLETE')).expect(200)
    await quiet()
    send.mockRestore()
    expect(outbox).toMatchObject([{ to: BUYER }])
  })

  it('tells the house once that the code did not leave', async () => {
    const send = jest.spyOn(mailer(), 'send').mockImplementation(async (mail) => {
      if (mail.to === BUYER) throw Object.assign(new Error('550'), { responseCode: 550 })
      outbox.push(mail)
    })
    await Promise.all(Array.from({ length: 3 }, () => hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED')).expect(200)))
    await tried(send, 2)
    send.mockRestore()
    expect(outbox).toMatchObject([{ to: CONTACT_EMAIL, subject: 'O e-mail com o código não saiu: pedido HP17715690036014' }])
    expect((await sales()).sales).toMatchObject([{ emailedAt: null }])
  })

  it('what a dead mail server or a deploy left halfway is finished later', async () => {
    const send = jest.spyOn(mailer(), 'send').mockRejectedValue(new Error('down'))
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED')).expect(200)
    await tried(send, 2)
    send.mockRestore()
    const run = () => ctx.app.get(SaleScheduler, { strict: false }).run()
    await run()
    expect(outbox).toHaveLength(0)
    // As if it had happened a while ago, in the middle of the e-mail.
    const before = new Date(Date.now() - 11 * 60_000)
    await ctx.prisma.courseSale.updateMany({ data: { sendingAt: before, updatedAt: before } })
    await run()
    await run()
    expect(outbox).toMatchObject([{ to: BUYER }])
  })

  it("forgets the buyer's e-mail of a product nobody linked in a week", async () => {
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED', { product: { id: 99 } })).expect(200)
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED', { transaction: 'HP3' })).expect(200)
    await mails(2)
    const retention = ctx.app.get(RetentionService, { strict: false })
    expect((await retention.forget()).buyerEmails).toBe(0)
    await ctx.prisma.courseSale.updateMany({ data: { createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) } })
    expect((await retention.forget()).buyerEmails).toBe(1)
    expect(await ctx.prisma.courseSale.findMany({ orderBy: { orderId: 'asc' }, select: { email: true } })).toEqual([{ email: null }, { email: BUYER }])
  })

  it('a product without a course is told to the house, and its buyer gets the code when the admin links it', async () => {
    const notice = hotmartBody('PURCHASE_APPROVED', 'APPROVED', { product: { id: 99 }, transaction: 'HP2' })
    await hotmart(notice).expect(200)
    await hotmart(notice).expect(200)
    const before = await sales()
    expect(before).toMatchObject({ sales: [{ course: null, code: null, email: BUYER }], waiting: 1, month: { sales: 1, refunds: 0, kept: 1 } })
    expect(before.month.month).toMatch(/^\d{4}-\d{2}$/)
    await quiet()
    expect(outbox).toMatchObject([{ to: CONTACT_EMAIL, subject: 'Compra sem curso ligado: pedido HP2', text: expect.stringContaining('pedido HP2, produto 99') }])

    await link('HOTMART', '99', 'nenhum').expect(404)
    expect((await link('HOTMART', '99').expect(200)).body).toEqual({ delivered: 1 })
    expect((await mails(2))[1]).toMatchObject({ to: BUYER, text: expect.stringContaining((await sales()).sales[0].code) })
    expect((await sales()).waiting).toBe(0)
  })

  it('without the buyer e-mail the sale is kept, and the admin sends the code to an address', async () => {
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED', { buyer: {} })).expect(200)
    expect(await mails(1)).toMatchObject([{ to: CONTACT_EMAIL, subject: 'Compra sem o e-mail de quem comprou: pedido HP17715690036014' }])
    outbox.length = 0
    const { platform, orderId, productId, code } = (await sales()).sales[0]
    const key = { platform, orderId, productId }
    expect((await sendCode(key).expect(409)).body.code).toBe('SALE_NOT_DELIVERABLE')
    await sendCode({ ...key, email: 'não é e-mail' }).expect(400)
    await sendCode({ ...key, email: ' Certo@Example.com ' }).expect(204)
    expect(outbox).toMatchObject([{ to: 'certo@example.com', text: expect.stringContaining(code) }])
    await sendCode({ ...key, orderId: 'outro' }).expect(404)
  })

  it('tells the admin when the e-mail did not leave, and never logs the address', async () => {
    const send = jest.spyOn(mailer(), 'send').mockRejectedValue(Object.assign(new Error(`550 <${BUYER}> unknown`), { code: 'EENVELOPE', responseCode: 550 }))
    const written: string[] = []
    const spies = (['stdout', 'stderr'] as const).map((stream) =>
      jest.spyOn(process[stream], 'write').mockImplementation((text) => written.push(String(text)) > 0))
    await hotmart(hotmartBody('PURCHASE_APPROVED', 'APPROVED')).expect(200)
    const { platform, orderId, productId, emailedAt } = (await sales()).sales[0]
    const refused = await sendCode({ platform, orderId, productId })
    for (const spy of [...spies, send]) spy.mockRestore()

    expect(emailedAt).toBeNull()
    expect(refused).toMatchObject({ status: 409, body: { code: 'MAIL_NOT_SENT' } })
    expect(written.join('')).not.toContain(BUYER)
  })

  it('the admin routes are for admins', async () => {
    const student = await register('curioso@example.com')
    await http().get('/api/admin/sales').set('Authorization', `Bearer ${student}`).expect(403)
    await http().get('/api/admin/sales').expect(401)
  })
})
