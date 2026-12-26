import request from 'supertest'
import { CONTACT_EMAIL, MailNotSentError, type IMailer, type MailMessage } from '@chess-openings/domain'
import { MAILER } from '../src/infrastructure/services/mailer'
import { moneyReturnOf } from '../src/infrastructure/services/stripe-checkout.gateway'
import { CheckoutScheduler } from '../src/modules/checkout/checkout.scheduler'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'
import { StripeStandIn, type Card } from './stripe-stand-in'

const COURSE = 'sicilian-defense'
const SECRET = 'whsec_invented_for_the_tests'
const PRICE = { course: COURSE, amount: 2000, presaleAmount: 1000, presaleEndsOn: '2099-01-31', arrivesOn: '2099-03-15' }

describe('The checkout of the house (e2e)', () => {
  let ctx: TestContext
  let outbox: MailMessage[]
  let ana: string
  let bia: string
  let admin: string
  const stripe = new StripeStandIn(SECRET)

  const http = () => request(ctx.app.getHttpServer())
  const signIn = async (email: string, role?: 'ADMIN') => {
    await http().post('/api/auth/register').send({ email, password: 'securepass123' }).expect(201)
    if (role) await ctx.prisma.user.update({ where: { email }, data: { role } })
    return (await http().post('/api/auth/login').send({ email, password: 'securepass123' })).body.token as string
  }
  const open = (token: string | null, over: object = {}) => {
    const call = http().post('/api/checkout')
    return (token ? call.set('Authorization', `Bearer ${token}`) : call).send({ course: COURSE, country: 'US', language: 'en', ...over })
  }
  const sessionOf = (url: string) => url.slice(url.lastIndexOf('/') + 1)
  const buy = async (token: string | null, card: Card = {}) => {
    const { body } = await open(token).expect(200)
    const session = sessionOf(body.url)
    return { session, payment: stripe.pay(session, card) }
  }
  const send = ({ body, signature }: { body: string; signature: string }) =>
    http().post('/api/sale-notices/stripe').set('Content-Type', 'application/json').set('Stripe-Signature', signature).send(body)
  const notice = (type: string, payment: string | null) => send(stripe.notice(type, payment))
  const comeBack = (checkoutId: string) => http().post('/api/checkout/return').send({ checkoutId })
  const owns = async (email: string) => (await ctx.prisma.courseAccess.count({ where: { course: COURSE, user: { email } } })) > 0
  const purchase = (paymentId: string) => ctx.prisma.coursePurchase.findUnique({ where: { paymentId } })
  // The e-mails and the returns happen after the answer.
  const until = async (done: () => Promise<boolean> | boolean, after = 200) => {
    for (let i = 0; i < 250 && !(await done()); i++) await new Promise((resolve) => setTimeout(resolve, 20))
    await new Promise((resolve) => setTimeout(resolve, after))
  }

  beforeAll(async () => {
    process.env.STRIPE_API_URL = await stripe.start()
    ctx = await createTestApp()
    outbox = ctx.app.get<{ outbox: MailMessage[] }>(MAILER, { strict: false }).outbox
    await resetDatabase(ctx.prisma)
    await ctx.prisma.opening.create({ data: { name: 'Sicilian Defense', slug: COURSE, styleTags: [], accessMode: 'PAID', freeLessonCount: 0, language: 'en' } })
    ana = await signIn('ana@example.com')
    bia = await signIn('bia@example.com')
    admin = await signIn('owner@example.com', 'ADMIN')
  }, 60_000)

  beforeEach(async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_invented'
    process.env.STRIPE_WEBHOOK_SECRET = SECRET
    outbox.length = 0
    stripe.returns.length = 0
    stripe.refundAnswer = 'succeeded'
    await ctx.prisma.coursePurchase.deleteMany()
    await ctx.prisma.courseSale.deleteMany()
    await ctx.prisma.courseAccess.deleteMany()
    await ctx.prisma.accessCode.deleteMany()
    await ctx.prisma.coursePrice.deleteMany()
    await ctx.prisma.coursePrice.create({ data: PRICE })
  })

  afterEach(async () => {
    // An e-mail still on its way would land in the outbox of the next test.
    await until(async () => (await ctx.prisma.courseSale.count({ where: { status: 'APPROVED', emailedAt: null, email: { not: null } } })) === 0, 0)
    for (const name of ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_LIVE', 'SALE_CLOSED_COUNTRIES']) delete process.env[name]
  })

  afterAll(async () => {
    delete process.env.STRIPE_API_URL
    await ctx.app.close()
    await stripe.stop()
  })

  describe('before paying', () => {
    it("opens Stripe's page with the price of the house, whatever the browser sends", async () => {
      const { body } = await open(ana).expect(200)
      const { fields } = stripe.sessions.get(sessionOf(body.url))!
      expect(fields).toMatchObject({
        mode: 'payment',
        locale: 'en',
        customer_email: 'ana@example.com',
        billing_address_collection: 'required',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': '1000',
        'line_items[0][price_data][product_data][name]': 'Sicilian Defense',
        'payment_intent_data[metadata][course]': COURSE,
        'payment_intent_data[metadata][presale]': 'true',
      })
      expect(fields.success_url).toMatch(/\/compra\/\{CHECKOUT_SESSION_ID\}$/)
      const cheap = await open(ana, { amount: 1 }).expect(200)
      expect(stripe.sessions.get(sessionOf(cheap.body.url))!.fields['line_items[0][price_data][unit_amount]']).toBe('1000')
    })

    it.each([
      ['a closed country', { country: 'DE' }, 403, 'COUNTRY_CLOSED'],
      ['a country whose cards do not pay in dollars', { country: 'BR' }, 403, 'CARD_NOT_SERVED'],
      ['a course without a price', { course: 'other' }, 404, 'COURSE_NOT_FOR_SALE'],
    ])('says so before the card: %s', async (_, over, status, code) => {
      const { body } = await open(ana, over).expect(status)
      expect(body.code).toBe(code)
    })

    it('the page of the course, and its closed lesson, bring the price of today', async () => {
      const today = { currency: 'USD', amount: 1000, laterAmount: 2000, presaleEndsOn: '2099-01-31', arrivesOn: '2099-03-15' }
      expect((await http().get(`/api/openings/${COURSE}`).expect(200)).body.price).toEqual(today)
      const { id } = await ctx.prisma.lesson.create({ data: { title: 'Closed', order: 1, opening: { connect: { slug: COURSE } } } })
      const locked = await http().get(`/api/lessons/${id}`).set('Authorization', `Bearer ${ana}`).expect(403)
      expect(locked.body.course.price).toEqual(today)
      await ctx.prisma.lesson.delete({ where: { id } })
      await ctx.prisma.coursePrice.update({ where: { course: COURSE }, data: { calledOffAt: new Date() } })
      expect((await http().get(`/api/openings/${COURSE}`)).body.price).toBeNull()
    })

    it('follows the list of closed countries of the hosting', async () => {
      process.env.SALE_CLOSED_COUNTRIES = 'us, CA'
      await open(ana).expect(403)
      await open(ana, { country: 'DE' }).expect(200)
      process.env.SALE_CLOSED_COUNTRIES = 'none'
      await open(ana).expect(200)
    })

    it('does not sell a course already owned', async () => {
      const { payment } = await buy(ana)
      await notice('checkout.session.completed', payment).expect(200)
      expect((await open(ana).expect(409)).body.code).toBe('COURSE_ALREADY_OWNED')
    })

    it('without a key, or with a live one nobody turned on, there is nothing to buy', async () => {
      for (const key of ['', 'sk_live_invented']) {
        process.env.STRIPE_SECRET_KEY = key
        await open(ana).expect(404)
        await comeBack('cs_test_000000000000000000000001').expect(404)
        await notice('checkout.session.completed', 'pi_test_1').expect(404)
        expect((await http().get(`/api/openings/${COURSE}`)).body.price).toBeNull()
      }
    })

    it('on the public site, a test key sells to administrators only', async () => {
      process.env.NODE_ENV = 'production'
      try {
        await open(ana).expect(404)
        await open(null).expect(404)
        await open(admin).expect(200)
        const priceFor = async (token: string) => (await http().get(`/api/openings/${COURSE}`).set('Authorization', `Bearer ${token}`)).body.price
        expect(await priceFor(ana)).toBeNull()
        expect(await priceFor(admin)).toMatchObject({ amount: 1000 })
        process.env.STRIPE_SECRET_KEY = 'sk_live_invented'
        await open(admin).expect(404)
      } finally {
        process.env.NODE_ENV = 'test'
      }
    })
  })

  describe('the notice', () => {
    it('is refused without the right signature, changed on the way, or sent again much later', async () => {
      const { payment } = await buy(ana)
      const good = stripe.notice('checkout.session.completed', payment)
      await send({ ...good, signature: 't=1,v1=00' }).expect(401)
      await send(stripe.notice('checkout.session.completed', payment, { secret: 'whsec_other' })).expect(401)
      await send({ ...good, body: good.body.replace('false', 'true') }).expect(401)
      await send(stripe.notice('checkout.session.completed', payment, { timestamp: Math.floor(Date.now() / 1000) - 3600 })).expect(401)
      expect(await owns('ana@example.com')).toBe(false)
      await send(good).expect(200)
      expect(await owns('ana@example.com')).toBe(true)
    })

    it('repeated, or five at once, delivers one code and one e-mail', async () => {
      const { payment } = await buy(ana)
      await Promise.all(Array.from({ length: 5 }, () => notice('checkout.session.completed', payment).expect(200)))
      await notice('checkout.session.completed', payment).expect(200)
      await until(() => outbox.length > 0)
      expect(await ctx.prisma.accessCode.count()).toBe(1)
      expect(await ctx.prisma.courseAccess.count()).toBe(1)
      expect(outbox).toHaveLength(1)
      expect(outbox[0]).toMatchObject({ to: 'ana@example.com', subject: 'Your purchase is confirmed: Sicilian Defense' })
      expect(outbox[0].text).toContain('arrives by March 15, 2099. If it is not made, you get your money back.')
      // The course is in the account already: no code to redeem.
      const { code } = await ctx.prisma.accessCode.findFirstOrThrow()
      expect(outbox[0].text).toContain(`/openings/${COURSE}`)
      expect(outbox[0].text).not.toContain(code)
      expect(await purchase(payment)).toMatchObject({ amount: 1000, currency: 'USD', country: 'US', presale: true, returnState: null })
    })

    it.each([
      ['pt', 'Sua compra está garantida: Sicilian Defense', /[^n]\/resgatar\//],
      ['en', 'Your purchase is confirmed: Sicilian Defense', /\/en\/resgatar\//],
      ['es', 'Tu compra está confirmada: Sicilian Defense', /\/es\/resgatar\//],
    ])('the e-mail of the purchase speaks the language it was made in, and links to it: %s', async (language, subject, link) => {
      const { body } = await open(null, { language }).expect(200)
      await notice('checkout.session.completed', stripe.pay(sessionOf(body.url), { email: 'c@example.com' })).expect(200)
      await until(() => outbox.length > 0)
      expect(outbox).toMatchObject([{ to: 'c@example.com', subject }])
      expect(outbox[0].text).toMatch(link)
    })

    it('about something else changes nothing', async () => {
      await notice('charge.refunded', null).expect(200)
      await notice('checkout.session.completed', 'pi_of_another_shop').expect(200)
      await notice('customer.created', 'pi_test_1').expect(200)
      expect(await ctx.prisma.coursePurchase.count()).toBe(0)
    })

    it('a payment the bank has not confirmed opens nothing', async () => {
      const { payment, session } = await buy(ana, { status: 'processing' })
      await notice('checkout.session.completed', payment).expect(200)
      expect((await comeBack(session).expect(200)).body.status).toBe('WAITING')
      expect(await owns('ana@example.com')).toBe(false)
      stripe.payments.get(payment)!.status = 'succeeded'
      await notice('checkout.session.async_payment_succeeded', payment).expect(200)
      expect(await owns('ana@example.com')).toBe(true)
    })

    it('a refund or a dispute closes the course, and an approval that comes later does not open it again', async () => {
      const first = await buy(ana)
      await notice('checkout.session.completed', first.payment).expect(200)
      stripe.refundByHand(first.payment)
      await notice('charge.refunded', first.payment).expect(200)
      expect(await owns('ana@example.com')).toBe(false)

      const second = await buy(bia)
      stripe.payments.get(second.payment)!.dispute = 'needs_response'
      await notice('charge.dispute.created', second.payment).expect(200)
      await notice('checkout.session.completed', second.payment).expect(200)
      expect(await owns('bia@example.com')).toBe(false)
      expect(await purchase(second.payment)).toMatchObject({ disputed: true, returnState: null })
      expect(stripe.returns).toEqual([])
    })

    it('a dispute won gives the course back; one lost, or still open, does not', async () => {
      const mine = await buy(ana)
      const guest = await buy(null, { email: 'c@example.com' })
      const { code } = (await comeBack(guest.session).expect(200)).body as { code: string }
      await notice('checkout.session.completed', mine.payment).expect(200)
      await until(() => outbox.length === 2)
      const decide = async (status: string, type: string) => {
        for (const { payment } of [mine, guest]) {
          stripe.payments.get(payment)!.dispute = status
          await notice(type, payment).expect(200)
        }
      }
      const redeem = () => http().post('/api/access/redeem').set('Authorization', `Bearer ${bia}`).send({ code })

      await decide('needs_response', 'charge.dispute.created')
      await decide('lost', 'charge.dispute.closed')
      expect(await owns('ana@example.com')).toBe(false)
      await redeem().expect(410)

      outbox.length = 0
      await decide('won', 'charge.dispute.funds_reinstated')
      await decide('won', 'charge.dispute.funds_reinstated')
      expect(await owns('ana@example.com')).toBe(true)
      await until(() => outbox.length >= 2)
      expect(outbox.map(({ to }) => to).sort()).toEqual(['ana@example.com', 'c@example.com'])
      expect(outbox.find(({ to }) => to === 'c@example.com')!.text).toContain(code)
      await redeem().expect(201)
      expect(await purchase(mine.payment)).toMatchObject({ disputed: false, returnReason: null })
      expect(stripe.returns).toEqual([])
    })

    it('a part of the money returned by hand leaves the course open', async () => {
      const { payment } = await buy(ana)
      await notice('checkout.session.completed', payment).expect(200)
      stripe.refundByHand(payment, 500)
      await notice('charge.refunded', payment).expect(200)
      expect(await owns('ana@example.com')).toBe(true)
    })
  })

  describe('coming back from paying', () => {
    it('opens the course even before the notice', async () => {
      const { session, payment } = await buy(ana)
      expect((await comeBack(session).expect(200)).body).toEqual({ status: 'OPENED', course: COURSE, code: null, reason: null })
      await notice('checkout.session.completed', payment).expect(200)
      expect(await ctx.prisma.accessCode.count()).toBe(1)
    })

    it('without an account, brings the code, which opens the course in the account created next', async () => {
      const { session } = await buy(null, { email: 'New@Example.com' })
      const { body } = await comeBack(session).expect(200)
      expect(body).toMatchObject({ status: 'CODE', code: expect.stringMatching(/^\w{4}-\w{4}-\w{4}$/) })
      await http().post('/api/access/redeem').set('Authorization', `Bearer ${bia}`).send({ code: body.code }).expect(201)
      expect(await owns('bia@example.com')).toBe(true)
      await until(() => outbox.length > 0)
      expect(outbox[0].to).toBe('new@example.com')
    })

    it('knows no page that Stripe does not', async () => {
      expect((await comeBack('cs_test_999999999999999999999999').expect(404)).body.code).toBe('CHECKOUT_NOT_FOUND')
      await comeBack('../../refunds').expect(400)
      const { body } = await open(ana).expect(200)
      await comeBack(sessionOf(body.url)).expect(404)
    })
  })

  describe('money that goes back by itself', () => {
    it.each([
      ['the bill', { billing: 'DE', card: 'US' }],
      ['the card', { billing: 'US', card: 'DE' }],
    ])('a closed country, by %s: notices repeated and out of order give one return and one e-mail', async (_, card) => {
      const { payment, session } = await buy(ana, card)
      await notice('refund.updated', payment).expect(200)
      await Promise.all([notice('checkout.session.completed', payment).expect(200), notice('checkout.session.completed', payment).expect(200)])
      expect((await comeBack(session).expect(200)).body).toMatchObject({ status: 'RETURNED', reason: 'COUNTRY', code: null })
      await until(async () => (await purchase(payment))?.returnToldAt != null && outbox.length > 0)
      await notice('charge.refunded', payment).expect(200)
      await notice('checkout.session.completed', payment).expect(200)
      await until(() => outbox.length > 0)

      expect(stripe.returns).toEqual([{ payment, key: `return-${payment}-1` }])
      expect(await owns('ana@example.com')).toBe(false)
      expect(await ctx.prisma.accessCode.count()).toBe(0)
      expect(await purchase(payment)).toMatchObject({ returnReason: 'COUNTRY', returnState: 'DONE', email: null })
      expect(outbox).toMatchObject([{ to: 'ana@example.com', subject: 'Your money is on its way back: Sicilian Defense' }])
    }, 20_000)

    it('two payments of one account at once: one stays, the other goes back', async () => {
      const one = await buy(ana)
      const two = await buy(ana)
      await Promise.all([one, two].map(({ payment }) => notice('checkout.session.completed', payment).expect(200)))
      await until(() => stripe.returns.length > 0)
      expect(stripe.returns).toHaveLength(1)
      expect(await owns('ana@example.com')).toBe(true)
      expect(await ctx.prisma.coursePurchase.count({ where: { returnReason: 'REPEATED', returnState: 'DONE' } })).toBe(1)
      expect(await ctx.prisma.coursePurchase.count({ where: { returnReason: null } })).toBe(1)
    }, 20_000)

    it('without balance it is not called returned; it is asked for again and then told', async () => {
      stripe.refundAnswer = 'refused'
      const { payment } = await buy(ana, { billing: 'DE' })
      await notice('checkout.session.completed', payment).expect(200)
      await until(() => outbox.length > 0)
      expect(await purchase(payment)).toMatchObject({ returnState: 'ASKED', returnProblem: 'balance_insufficient' })
      expect(outbox).toMatchObject([{ to: CONTACT_EMAIL }])

      stripe.refundAnswer = 'pending'
      const again = async () => {
        await ctx.prisma.coursePurchase.update({ where: { paymentId: payment }, data: { returnTriedAt: new Date(Date.now() - 11 * 60_000) } })
        await ctx.app.get(CheckoutScheduler).run()
      }
      await ctx.app.get(CheckoutScheduler).run()
      expect(stripe.returns).toHaveLength(1)
      await again()
      expect(stripe.returns).toHaveLength(2)
      expect(await purchase(payment)).toMatchObject({ returnState: 'PENDING', returnProblem: 'insufficient_funds' })
      await again()
      expect(stripe.returns).toHaveLength(2)
      expect(outbox).toHaveLength(1)

      stripe.payments.get(payment)!.refunds[0].status = 'succeeded'
      await notice('refund.updated', payment).expect(200)
      await until(() => outbox.length > 1)
      expect(await purchase(payment)).toMatchObject({ returnState: 'DONE', returnProblem: null })
      expect(outbox[1].to).toBe('ana@example.com')
    }, 20_000)
  })

  describe('the administrator', () => {
    const as = (token: string) => ({ Authorization: `Bearer ${token}` })
    const read = async () => (await http().get('/api/admin/checkout').set(as(admin)).expect(200)).body
    const callOff = (agreed: object) => http().post(`/api/admin/checkout/presales/${COURSE}/call-off`).set(as(admin)).send(agreed)
    const setPrice = (body: object) => http().put(`/api/admin/checkout/prices/${COURSE}`).set(as(admin)).send(body)
    const paid = async (token: string | null, card: Card = {}) => {
      const { payment } = await buy(token, card)
      await notice('checkout.session.completed', payment).expect(200)
      return payment
    }

    it('is the only one who sees the money and changes prices', async () => {
      for (const token of [ana, bia]) {
        await http().get('/api/admin/checkout').set(as(token)).expect(403)
        await http().put(`/api/admin/checkout/prices/${COURSE}`).set(as(token)).send({ amount: 100 }).expect(403)
        await http().post(`/api/admin/checkout/presales/${COURSE}/call-off`).set(as(token)).send({ count: 0, total: 0 }).expect(403)
        await http().post('/api/admin/checkout/returns/retry').set(as(token)).expect(403)
      }
      await http().get('/api/admin/checkout').expect(401)
    })

    it('sets the price, and stops selling', async () => {
      await setPrice({ amount: 3000 }).expect(200)
      const { body } = await open(ana).expect(200)
      expect(stripe.sessions.get(sessionOf(body.url))!.fields['line_items[0][price_data][unit_amount]']).toBe('3000')
      expect((await setPrice({ amount: 3000, presaleAmount: 1000 }).expect(400)).body).toMatchObject({ code: 'PRICE_INVALID' })
      await setPrice({ amount: '3000' }).expect(400)
      await http().delete(`/api/admin/checkout/prices/${COURSE}`).set(as(admin)).expect(204)
      await open(ana).expect(404)
      expect((await http().get('/api/admin/checkout/prices').set(as(admin))).body).toEqual([])
    })

    it('sells neither a draft nor a free course', async () => {
      for (const state of [{ status: 'DRAFT' as const }, { accessMode: 'FREE' as const }]) {
        await ctx.prisma.opening.update({ where: { slug: COURSE }, data: state })
        await open(ana).expect(404)
        await ctx.prisma.opening.update({ where: { slug: COURSE }, data: { status: 'PUBLISHED', accessMode: 'PAID' } })
      }
    })

    it('a payment that arrives after the presale was undone and its price taken away goes back too', async () => {
      const late = sessionOf((await open(ana).expect(200)).body.url)
      const kept = await paid(bia)
      await callOff({ count: 1, total: 1000 }).expect(204)
      await until(async () => (await read()).unfinished === 0)
      await http().delete(`/api/admin/checkout/prices/${COURSE}`).set(as(admin)).expect(204)

      const payment = stripe.pay(late, {})
      await notice('checkout.session.completed', payment).expect(200)
      await until(async () => (await purchase(payment))?.returnState === 'DONE')
      expect(await purchase(payment)).toMatchObject({ returnReason: 'PRESALE', returnState: 'DONE' })
      expect(stripe.returns.map((each) => each.payment)).toEqual([kept, payment])
      expect(await owns('ana@example.com')).toBe(false)
    })

    it('says how the house is set up, without the key', async () => {
      expect(await read()).toMatchObject({ mode: 'TEST', noticesReady: true, presales: [{ course: COURSE, waiting: { count: 0, total: 0 } }], returns: [] })
      delete process.env.STRIPE_SECRET_KEY
      const off = await read()
      expect(off.mode).toBe('OFF')
      expect((await callOff({ count: 0, total: 0 }).expect(409)).body.code).toBe('CHECKOUT_OFF')
    })

    it('returns a whole presale once, only for what was agreed to, and says what did not leave', async () => {
      const kept = [await paid(ana), await paid(bia), await paid(null, { email: 'c@example.com' })]
      const disputed = await paid(null, { email: 'd@example.com' })
      stripe.payments.get(disputed)!.dispute = 'needs_response'
      await notice('charge.dispute.created', disputed).expect(200)
      await until(() => outbox.length === 4)
      outbox.length = 0
      expect((await read()).presales[0].waiting).toEqual({ count: 3, total: 3000 })
      expect((await callOff({ count: 2, total: 2000 }).expect(409)).body.code).toBe('PRESALE_CHANGED')
      expect((await http().delete(`/api/admin/checkout/prices/${COURSE}`).set(as(admin)).expect(409)).body.code).toBe('PRESALE_OWED')
      expect(stripe.returns).toEqual([])

      stripe.refundAnswer = 'refused'
      await callOff({ count: 3, total: 3000 }).expect(204)
      await until(async () => (await ctx.prisma.coursePurchase.count({ where: { returnProblem: 'balance_insufficient' } })) === 3)
      const stuck = await read()
      expect(stuck.unfinished).toBe(3)
      expect(stuck.presales[0]).toMatchObject({ waiting: { count: 0 }, returned: { count: 0 }, notReturned: { count: 3, total: 3000 } })
      // Only the house hears of it, and once an hour at most: a test before this one may have used that.
      expect(outbox.filter(({ to }) => to !== CONTACT_EMAIL)).toEqual([])
      outbox.length = 0
      await open(ana).expect(404)
      expect((await setPrice({ amount: 3000 }).expect(409)).body.code).toBe('PRESALE_BEING_RETURNED')

      stripe.refundAnswer = 'succeeded'
      stripe.returns.length = 0
      expect((await http().post('/api/admin/checkout/returns/retry').set(as(admin)).expect(200)).body).toEqual({ retried: 3 })
      await callOff({ count: 3, total: 3000 }).expect(204)
      await until(async () => (await read()).unfinished === 0 && outbox.length === 3)
      expect(stripe.returns.map(({ payment }) => payment).sort()).toEqual([...kept].sort())
      expect((await read()).presales[0]).toMatchObject({ returned: { count: 3, total: 3000 }, notReturned: { count: 0, total: 0 } })
      expect(await owns('ana@example.com')).toBe(false)
      expect(outbox.map(({ text }) => text.includes('will not be made'))).toEqual([true, true, true])

      await callOff({ count: 0, total: 0 }).expect(204)
      expect((await http().post('/api/admin/checkout/returns/retry').set(as(admin))).body).toEqual({ retried: 0 })
      expect(stripe.returns).toHaveLength(3)
    }, 30_000)
  })

  describe('a second presale of a course already delivered', () => {
    const as = (token: string) => ({ Authorization: `Bearer ${token}` })
    const setPrice = (body: object) => http().put(`/api/admin/checkout/prices/${COURSE}`).set(as(admin)).send({ amount: 2000, ...body })
    const reopen = () => setPrice({ presaleAmount: 1500, presaleEndsOn: '2099-05-31', arrivesOn: '2099-07-15' }).expect(200)
    const callOff = (agreed: object) => http().post(`/api/admin/checkout/presales/${COURSE}/call-off`).set(as(admin)).send(agreed)
    const presale = async () => (await http().get('/api/admin/checkout').set(as(admin)).expect(200)).body.presales[0]
    const paid = async (email: string) => {
      const { payment } = await buy(null, { email })
      await notice('checkout.session.completed', payment).expect(200)
      return payment
    }
    const dispute = async (payment: string, status: string) => {
      stripe.payments.get(payment)!.dispute = status
      await notice(status === 'needs_response' ? 'charge.dispute.created' : 'charge.dispute.closed', payment).expect(200)
    }
    const allReturned = (count: number) => until(async () => (await ctx.prisma.coursePurchase.count({ where: { returnReason: 'PRESALE', returnState: 'DONE' } })) === count)
    const returns = () => stripe.returns.map(({ payment }) => payment).sort()
    const isOpen = async (orderId: string) => (await ctx.prisma.courseSale.findFirstOrThrow({ where: { orderId } })).status === 'APPROVED'

    it('called off, returns only what was bought in it, though nobody was told that the first arrived', async () => {
      const first = { kept: await paid('a1@example.com'), won: await paid('a2@example.com'), lost: await paid('a3@example.com'), returned: await paid('a4@example.com') }
      await dispute(first.won, 'needs_response')
      await dispute(first.lost, 'needs_response')
      stripe.refundByHand(first.returned)
      await notice('charge.refunded', first.returned).expect(200)
      expect((await presale()).waiting).toEqual({ count: 1, total: 1000 })

      expect((await setPrice({ arrivesOn: null }).expect(409)).body.code).toBe('PRESALE_DELIVERY')
      expect((await presale()).waiting.count).toBe(1)
      await setPrice({ arrivesOn: null, delivered: true }).expect(200)
      await reopen()
      expect(await ctx.prisma.coursePurchase.count({ where: { arrivalToldAt: { not: null } } })).toBe(0)
      expect((await presale()).waiting).toEqual({ count: 0, total: 0 })

      const second = [await paid('b1@example.com'), await paid('b2@example.com')]
      await setPrice({ amount: 2500, arrivesOn: '2099-08-15' }).expect(200)
      second.push(await paid('b3@example.com'))
      await dispute(first.won, 'won')
      expect((await presale()).waiting).toEqual({ count: 3, total: 5500 })
      expect((await callOff({ count: 4, total: 6500 }).expect(409)).body.code).toBe('PRESALE_CHANGED')

      await callOff({ count: 3, total: 5500 }).expect(204)
      await allReturned(3)
      expect(returns()).toEqual([...second].sort())
      for (const payment of second) expect(await isOpen(payment)).toBe(false)
      for (const payment of [first.kept, first.won]) {
        expect(await purchase(payment)).toMatchObject({ returnReason: null, returnState: null, disputed: false })
        expect(await isOpen(payment)).toBe(true)
      }
      expect(await purchase(first.lost)).toMatchObject({ disputed: true, returnReason: null })
      expect(await purchase(first.returned)).toMatchObject({ returnReason: 'BY_HAND', returnState: 'DONE' })

      // The bank decides for the house only now, with the second presale already undone.
      await dispute(first.lost, 'won')
      expect(await purchase(first.lost)).toMatchObject({ disputed: false, returnReason: null })
      expect(await isOpen(first.lost)).toBe(true)
      await ctx.app.get(CheckoutScheduler).run()
      expect(returns()).toEqual([...second].sort())
    }, 30_000)

    it('a payment of the first that lands after the delivery is not part of the second', async () => {
      const late = sessionOf((await open(null).expect(200)).body.url)
      await setPrice({ arrivesOn: null }).expect(200)
      const payment = stripe.pay(late, { email: 'late@example.com' })
      await notice('checkout.session.completed', payment).expect(200)
      await reopen()
      const second = await paid('b1@example.com')
      await callOff({ count: 1, total: 1500 }).expect(204)
      await allReturned(1)
      expect(returns()).toEqual([second])
      expect(await isOpen(payment)).toBe(true)
    }, 20_000)

    it('a dispute won after its own presale was undone goes back, even without a price', async () => {
      const payment = await paid('a1@example.com')
      await dispute(payment, 'needs_response')
      await callOff({ count: 0, total: 0 }).expect(204)
      await http().delete(`/api/admin/checkout/prices/${COURSE}`).set(as(admin)).expect(204)
      await dispute(payment, 'won')
      await allReturned(1)
      expect(returns()).toEqual([payment])
    }, 20_000)
  })

  describe('the course of a presale arrives', () => {
    const HOUR = 60 * 60_000
    const ago = (ms: number) => new Date(Date.now() - ms)
    const as = (token: string) => ({ Authorization: `Bearer ${token}` })
    const tell = (body: object = {}, token = admin) => http().post(`/api/admin/checkout/presales/${COURSE}/tell-buyers`).set(as(token)).send(body)
    const arrival = async () => (await http().get('/api/admin/checkout').set(as(admin)).expect(200)).body.presales[0]?.arrival
    const setPrice = (arrivesOn: string | null) => http().put(`/api/admin/checkout/prices/${COURSE}`).set(as(admin)).send({ amount: 2000, arrivesOn, delivered: true }).expect(200)
    const paid = async (token: string | null, over: { card?: Card; language?: string } = {}) => {
      const { body } = await open(token, { language: over.language ?? 'en' }).expect(200)
      const payment = stripe.pay(sessionOf(body.url), over.card ?? {})
      await notice('checkout.session.completed', payment).expect(200)
      return payment
    }
    const settled = () => until(async () => (await arrival()).sending === 0, 50)
    const mailTo = (address: string) => outbox.filter(({ to }) => to === address)
    let lesson: string

    beforeEach(async () => {
      await ctx.prisma.lesson.create({ data: { title: 'Retired', order: 1, retiredAt: new Date(), opening: { connect: { slug: COURSE } } } })
      lesson = (await ctx.prisma.lesson.create({ data: { title: 'First', order: 1, opening: { connect: { slug: COURSE } } } })).id
    })

    afterEach(async () => {
      await ctx.prisma.lesson.deleteMany({ where: { opening: { slug: COURSE } } })
      await ctx.prisma.opening.update({ where: { slug: COURSE }, data: { status: 'PUBLISHED' } })
    })

    // Four who keep the course (in three languages, one without an account), one returned, one disputed.
    const sellAndArrive = async () => {
      await paid(ana, { language: 'pt' })
      await paid(bia)
      const guest = await paid(null, { card: { email: 'c@example.com' }, language: 'es' })
      stripe.refundByHand(await paid(null, { card: { email: 'returned@example.com' } }))
      const disputed = await paid(null, { card: { email: 'disputed@example.com' } })
      const [returned] = [...stripe.payments.keys()].slice(-2)
      stripe.payments.get(disputed)!.dispute = 'needs_response'
      await notice('charge.refunded', returned).expect(200)
      await notice('charge.dispute.created', disputed).expect(200)
      await until(() => outbox.length >= 3)
      await setPrice(null)
      outbox.length = 0
      return (await ctx.prisma.courseSale.findFirstOrThrow({ where: { orderId: guest }, select: { code: { select: { code: true } } } })).code!.code
    }

    it('is told by the button of the administrator, once to each buyer who kept it, in the language they paid in', async () => {
      const code = await sellAndArrive()
      expect(outbox).toEqual([])
      expect(await arrival()).toEqual({ ready: true, toTell: 3, sending: 0, failed: 0, unsure: 0, told: 0 })
      await tell({}, ana).expect(403)

      await Promise.all([tell().expect(204), tell().expect(204), tell().expect(204)])
      await settled()
      expect(await arrival()).toMatchObject({ toTell: 0, told: 3 })
      expect(outbox.map(({ to, subject }) => [to, subject]).sort()).toEqual([
        ['ana@example.com', 'Seu curso chegou: Sicilian Defense'],
        ['bia@example.com', 'Your course has arrived: Sicilian Defense'],
        ['c@example.com', 'Tu curso llegó: Sicilian Defense'],
      ])
      expect(mailTo('ana@example.com')[0].text).toMatch(new RegExp(`Abrir a primeira lição: http[^ ]+[^n]/lessons/${lesson}\n`))
      expect(mailTo('bia@example.com')[0].text).toContain(`/en/lessons/${lesson}`)
      expect(mailTo('bia@example.com')[0].text).not.toContain('resgatar')
      expect(mailTo('c@example.com')[0].text).toContain(`/es/resgatar/${code}`)
    }, 20_000)

    it('is not told again when the course is taken off, promised for another day and published again', async () => {
      await sellAndArrive()
      await tell().expect(204)
      await settled()
      outbox.length = 0
      await ctx.prisma.opening.update({ where: { slug: COURSE }, data: { status: 'DRAFT' } })
      expect((await tell().expect(409)).body.code).toBe('COURSE_NOT_READY')
      expect(await arrival()).toMatchObject({ ready: false, told: 3 })
      await ctx.prisma.opening.update({ where: { slug: COURSE }, data: { status: 'PUBLISHED' } })
      await setPrice('2099-05-01')
      expect((await tell().expect(409)).body.code).toBe('COURSE_NOT_READY')
      expect(await arrival()).toBeNull()
      await setPrice(null)
      await tell({ unsure: true }).expect(204)
      await ctx.app.get(CheckoutScheduler).run()
      expect(outbox).toEqual([])
    }, 20_000)

    it('waits for a course that has no lesson yet', async () => {
      await sellAndArrive()
      await ctx.prisma.lesson.deleteMany({ where: { id: lesson } })
      expect(await arrival()).toMatchObject({ ready: false, toTell: 3 })
      await tell().expect(409)
      expect(outbox).toEqual([])
    })

    it('an e-mail that failed is tried again later, and only that one', async () => {
      await sellAndArrive()
      const mailer = ctx.app.get<IMailer>(MAILER, { strict: false })
      const real = mailer.send.bind(mailer)
      const send = jest.spyOn(mailer, 'send').mockImplementation(async (mail) => {
        if (mail.to === 'bia@example.com') throw new MailNotSentError('refused')
        await real(mail)
      })
      await tell().expect(204)
      await settled()
      expect(await arrival()).toMatchObject({ told: 2, failed: 1, sending: 0 })

      send.mockRestore()
      outbox.length = 0
      await ctx.app.get(CheckoutScheduler).run()
      expect(outbox).toEqual([])
      await ctx.prisma.coursePurchase.updateMany({ where: { arrivalFailedAt: { not: null } }, data: { arrivalFailedAt: ago(61 * 60_000) } })
      await ctx.app.get(CheckoutScheduler).run()
      expect(outbox.map(({ to }) => to)).toEqual(['bia@example.com'])
      expect(await arrival()).toMatchObject({ told: 3, failed: 0 })
    }, 20_000)

    // What a server that died in the middle leaves behind: one told, one halfway, one not begun.
    it('after a restart the others go on, and the one halfway is only sent again when asked for', async () => {
      await sellAndArrive()
      const mark = (email: string, data: object) => ctx.prisma.coursePurchase.updateMany({ where: { email, returnReason: null }, data: { arrivalAskedAt: ago(HOUR), ...data } })
      await mark('ana@example.com', { arrivalSendingAt: ago(HOUR), arrivalToldAt: ago(HOUR) })
      await mark('bia@example.com', { arrivalSendingAt: ago(HOUR) })
      await mark('c@example.com', {})
      await ctx.app.get(CheckoutScheduler).run()
      expect(outbox.map(({ to }) => to)).toEqual(['c@example.com'])
      expect(await arrival()).toMatchObject({ told: 2, unsure: 1, sending: 0 })

      await tell().expect(204)
      await settled()
      expect(outbox).toHaveLength(1)
      await tell({ unsure: true }).expect(204)
      await settled()
      expect(outbox.map(({ to }) => to)).toEqual(['c@example.com', 'bia@example.com'])
      expect(await arrival()).toMatchObject({ told: 3, unsure: 0 })
    }, 20_000)

    it('goes to the address the administrator corrected, and to nobody whose account is gone', async () => {
      const payment = await paid(null, { card: { email: 'typo@example.com' } })
      const token = await signIn('leaver@example.com')
      await paid(token)
      await until(() => outbox.length === 2)
      await ctx.prisma.courseSale.updateMany({ where: { orderId: payment }, data: { email: 'right@example.com' } })
      await http().post('/api/account/delete').set(as(token)).send({ password: 'securepass123' }).expect(204)
      await setPrice(null)
      outbox.length = 0
      await tell().expect(204)
      await settled()
      expect(outbox.map(({ to }) => to)).toEqual(['right@example.com'])
    }, 20_000)
  })

  it('a deleted account leaves the purchase without a name', async () => {
    const token = await signIn('gone@example.com')
    const { payment } = await buy(token)
    await notice('checkout.session.completed', payment).expect(200)
    const mine = (await http().get('/api/account/data').set('Authorization', `Bearer ${token}`)).body
    expect(JSON.stringify(mine)).toContain('"presale":true')
    await http().post('/api/account/delete').set('Authorization', `Bearer ${token}`).send({ password: 'securepass123' }).expect(204)
    expect(await purchase(payment)).toMatchObject({ userId: null, email: null })
  })
})

describe('what Stripe says about the money going back', () => {
  const refund = (amount: number, status: string, over: object = {}) => ({ amount, status, ...over })

  it.each([
    ['nothing asked', [], null],
    ['a part', [refund(10, 'succeeded')], null],
    ['all of it', [refund(100, 'succeeded')], { state: 'DONE', problem: null }],
    ['in two parts', [refund(60, 'succeeded'), refund(40, 'succeeded')], { state: 'DONE', problem: null }],
    ['on its way', [refund(100, 'pending', { pending_reason: 'processing' })], { state: 'PENDING', problem: null }],
    ['held for lack of balance', [refund(100, 'pending', { pending_reason: 'insufficient_funds' })], { state: 'PENDING', problem: 'insufficient_funds' }],
    ['failed after 45 days', [refund(100, 'failed', { failure_reason: 'insufficient_funds' })], { state: 'FAILED', problem: 'insufficient_funds' }],
    ['failed and asked again', [refund(100, 'pending'), refund(100, 'failed')], { state: 'PENDING', problem: null }],
  ])('%s', (_, refunds, expected) => expect(moneyReturnOf(100, refunds)).toEqual(expected))
})
