import { beforeEach, describe, expect, it } from 'vitest'
import type { AccessCodeRecord, IAccessCodeRepository } from '../../repositories/IAccessCodeRepository'
import type { CoursePrice } from '../../entities/CoursePrice'
import { CLOSED_COUNTRIES } from '../../entities/CoursePrice'
import type { CoursePayment, CoursePurchase } from '../../entities/CoursePurchase'
import { isKept } from '../../entities/CoursePurchase'
import type { CourseSale, SaleKey } from '../../entities/CourseSale'
import { CONTACT_EMAIL } from '../../entities/PreviewNote'
import type { IAccountRepository } from '../../repositories/IAccountRepository'
import type { ICourseAccessRepository } from '../../repositories/ICourseAccessRepository'
import type { ICoursePurchaseRepository, SeenBefore } from '../../repositories/ICoursePurchaseRepository'
import type { ICourseSaleRepository } from '../../repositories/ICourseSaleRepository'
import { CheckoutRefusedError, type ICheckoutGateway, type NewCheckout } from '../../services/ICheckoutGateway'
import type { MailMessage } from '../../services/IMailer'
import { CountryNotServedError, CourseAlreadyOwnedError, CourseNotForSaleError, OpenCheckout, ReturnMoney, SettlePayment } from '../BuyCourse'
import { RecordSale } from '../DeliverCourseSale'
import { RedeemAccessCode } from '../RedeemAccessCode'

const COURSE = 'siciliana'
const ORIGIN = 'https://casa.example'
const PRICE: CoursePrice = { course: COURSE, currency: 'USD', amount: 2000, presaleAmount: 1000, presaleEndsOn: '2027-01-31', arrivesOn: '2027-03-15', calledOffAt: null }
const PAID: CoursePayment = {
  id: 'pi_1', course: COURSE, paid: true, paidAt: new Date('2027-01-10T12:00:00Z'), userId: 'ana', email: 'ana@example.com', language: 'en',
  amount: 1000, currency: 'USD', presale: true, countries: ['US', 'US'], disputed: false, disputeWon: false, moneyReturn: null,
}

describe('buying a course of the house', () => {
  let now: Date
  let price: CoursePrice | null
  let sellable: boolean
  let payments: Map<string, CoursePayment>
  let opened: NewCheckout[]
  let ordered: { id: string; attempt: number }[]
  let refuse: string | null
  let purchases: Map<string, CoursePurchase>
  let turns: Map<string, { at: Date; attempts: number }>
  let told: Set<string>
  let saleRows: Map<string, CourseSale>
  let access: Map<string, string>
  let accounts: Set<string>
  let outbox: MailMessage[]
  let open: OpenCheckout
  let settle: SettlePayment
  let giveBack: ReturnMoney

  beforeEach(() => {
    now = new Date('2027-01-10T12:00:00Z')
    price = PRICE
    sellable = true
    payments = new Map([['pi_1', PAID]])
    opened = []
    ordered = []
    refuse = null
    purchases = new Map()
    turns = new Map()
    told = new Set()
    saleRows = new Map()
    access = new Map()
    accounts = new Set(['ana', 'bia'])
    outbox = []

    const gateway: ICheckoutGateway = {
      open: async (checkout) => (opened.push(checkout), { url: 'https://checkout.example/1' }),
      paymentOf: async () => 'pi_1',
      find: async (id) => payments.get(id) ?? null,
      returnMoney: async (id, attempt) => {
        ordered.push({ id, attempt })
        if (refuse) throw new CheckoutRefusedError(refuse)
        payments.set(id, { ...payments.get(id)!, moneyReturn: { state: 'DONE', problem: null } })
      },
    }
    const purchaseRepo: ICoursePurchaseRepository = {
      record: async (payment, decide) => {
        const same = (other: CoursePurchase) => (other.userId && payment.userId ? other.userId === payment.userId : other.email === payment.email)
        const seen: SeenBefore = {
          bought: [...purchases.values()].some((other) => other.paymentId !== payment.id && other.course === payment.course && isKept(other) && same(other)),
          presaleCalledOff: price?.calledOffAt != null,
          courseReady: price !== null && !price.arrivesOn && !price.calledOffAt,
        }
        const next = decide(purchases.get(payment.id) ?? null, seen)
        purchases.set(payment.id, next)
        return next
      },
      claimReturn: async (id, at, staleBefore) => {
        const turn = turns.get(id)
        if (purchases.get(id)?.returnState !== 'ASKED' || (turn && turn.at >= staleBefore)) return null
        const attempts = (turn?.attempts ?? 0) + 1
        turns.set(id, { at, attempts })
        return attempts
      },
      setReturnProblem: async (id, returnProblem) => void purchases.set(id, { ...purchases.get(id)!, returnProblem }),
      findReturnsToAsk: async () => [],
      claimReturnMail: async (id) => {
        const purchase = purchases.get(id)
        if (!purchase?.email || purchase.returnState !== 'DONE' || told.has(id)) return null
        told.add(id)
        return purchase
      },
      releaseReturnMail: async (id) => void told.delete(id),
      forgetEmail: async (id) => void purchases.set(id, { ...purchases.get(id)!, email: null }),
      findReturnsToTell: async () => [],
      tallyPresale: async () => ({ count: 0, total: 0 }),
      countPresaleBeingReturned: async () => 0,
      callOffPresale: async () => true,
      retryStuckReturns: async () => 0,
    }
    const idOf = (key: SaleKey) => [key.platform, key.orderId, key.productId].join('/')
    const sales = {
      findCourseOf: async () => null,
      courseTitle: async (course: string) => (course === COURSE ? { name: 'The Sicilian', language: 'en' as const, arrivesOn: price?.arrivesOn ?? null } : null),
      change: async (key: SaleKey, decide: (current: CourseSale | null) => CourseSale) => {
        const next = decide(saleRows.get(idOf(key)) ?? null)
        saleRows.set(idOf(key), next)
        if (next.status === 'REVERSED') for (const [user, code] of access) if (code === next.code) access.delete(user)
        return next
      },
    } as unknown as ICourseSaleRepository
    const accessRepo = { hasAccess: async (userId: string) => access.has(userId) } as unknown as ICourseAccessRepository
    const codes: IAccessCodeRepository = {
      findByCode: async (code) => {
        const sale = [...saleRows.values()].find((row) => row.code === code)
        const used = [...access.values()].includes(code)
        return sale ? ({ id: code, code, course: COURSE, maxUses: sale.status === 'REVERSED' ? 0 : 1, usedCount: used ? 1 : 0, expiresAt: null } satisfies AccessCodeRecord) : null
      },
      createMany: async () => {},
      consumeAndGrant: async (code, userId) => !!access.set(userId, code),
    }
    const accountRepo = { find: async (id: string) => (accounts.has(id) ? { id } : null) } as unknown as IAccountRepository
    const mailer = { send: async (mail: MailMessage) => void outbox.push(mail) }
    let byte = 0
    const recordSale = new RecordSale(sales, (size) => Uint8Array.from({ length: size }, () => byte++ % 200))
    const closed = () => CLOSED_COUNTRIES
    open = new OpenCheckout({ find: async () => price, isSellable: async () => sellable, save: async () => {}, remove: async () => {} }, sales, accessRepo, gateway, closed, () => now)
    settle = new SettlePayment(gateway, purchaseRepo, accessRepo, accountRepo, recordSale, new RedeemAccessCode(codes, accessRepo), closed)
    giveBack = new ReturnMoney(gateway, purchaseRepo, settle, sales, mailer, () => now)
  })

  const buy = (over: Partial<Parameters<OpenCheckout['execute']>[0]> = {}) =>
    open.execute({ course: COURSE, country: 'US', language: 'en', buyer: { userId: 'ana', email: 'ana@example.com' }, webOrigin: ORIGIN, ...over })
  const change = (over: Partial<CoursePayment>, id = 'pi_1') => payments.set(id, { ...payments.get(id)!, ...over })

  describe('before the card', () => {
    it("asks for today's price of the house", async () => {
      expect(await buy()).toEqual({ url: 'https://checkout.example/1' })
      expect(opened).toMatchObject([{ course: COURSE, courseName: 'The Sicilian', currency: 'USD', amount: 1000, presale: true, buyer: { userId: 'ana' } }])
    })

    it('says so when the course is not for sale', async () => {
      price = null
      await expect(buy()).rejects.toThrow(CourseNotForSaleError)
      price = PRICE
      await expect(buy({ course: 'nenhum' })).rejects.toThrow(CourseNotForSaleError)
      sellable = false
      await expect(buy()).rejects.toThrow(CourseNotForSaleError)
      expect(opened).toEqual([])
    })

    it.each([['DE', 'CLOSED'], ['BR', 'CARD']])('stops %s before the card, with the reason', async (country, problem) => {
      await expect(buy({ country })).rejects.toMatchObject({ problem })
      await expect(buy({ country })).rejects.toThrow(CountryNotServedError)
      expect(opened).toEqual([])
    })

    it('does not sell the same course twice to an account', async () => {
      access.set('ana', 'other')
      await expect(buy()).rejects.toThrow(CourseAlreadyOwnedError)
    })
  })

  describe('after the payment', () => {
    it('opens the course in the account that paid, once, however many times it is told', async () => {
      const first = await settle.execute('pi_1')
      expect(first).toMatchObject({ kind: 'kept', opened: true, code: expect.any(String) })
      expect(access.get('ana')).toBe(first.kind === 'kept' && first.code)
      expect(await settle.execute('pi_1')).toEqual(first)
      expect(ordered).toEqual([])
    })

    it('without an account, leaves the code for whoever comes back or reads the e-mail', async () => {
      change({ userId: null })
      expect(await settle.execute('pi_1')).toMatchObject({ kind: 'kept', opened: false, code: expect.any(String) })
      expect(access.size).toBe(0)
    })

    it('an account deleted in the middle does not lose the purchase', async () => {
      accounts.delete('ana')
      expect(await settle.execute('pi_1')).toMatchObject({ kind: 'kept', opened: false, code: expect.any(String) })
      expect(purchases.get('pi_1')).toMatchObject({ userId: null, email: 'ana@example.com' })
    })

    it('waits for the bank, and does not know payments of other things', async () => {
      change({ paid: false })
      expect(await settle.execute('pi_1')).toEqual({ kind: 'waiting' })
      expect(await settle.execute('pi_9')).toEqual({ kind: 'unknown' })
      expect(purchases.size + saleRows.size).toBe(0)
    })

    it('a refund or a dispute closes the course, even when it is heard of first', async () => {
      await settle.execute('pi_1')
      change({ moneyReturn: { state: 'DONE', problem: null } })
      expect(await settle.execute('pi_1')).toMatchObject({ kind: 'returned', reason: 'BY_HAND' })
      expect(access.size).toBe(0)

      payments.set('pi_2', { ...PAID, id: 'pi_2', userId: 'bia', email: 'bia@example.com', disputed: true })
      expect(await settle.execute('pi_2')).toMatchObject({ kind: 'returned', reason: 'DISPUTED' })
      expect(await settle.execute('pi_2')).toMatchObject({ kind: 'returned', reason: 'DISPUTED' })
      expect(access.size).toBe(0)
    })

    describe('a dispute the bank decides for the house', () => {
      const won = () => change({ disputed: false, disputeWon: true })
      beforeEach(async () => {
        await settle.execute('pi_1')
        change({ disputed: true })
        await settle.execute('pi_1')
        expect(access.size).toBe(0)
      })

      it('opens the course again, with the same code and a new e-mail to send', async () => {
        const [{ code }] = [...saleRows.values()]
        won()
        for (let i = 0; i < 2; i++) expect(await settle.execute('pi_1')).toMatchObject({ kind: 'kept', opened: true, code })
        expect([...saleRows.values()]).toMatchObject([{ status: 'APPROVED', email: 'ana@example.com', emailedAt: null }])
        expect(purchases.get('pi_1')).toMatchObject({ disputed: false, returnReason: null })
      })

      it('returns the money instead when the buyer paid again meanwhile, or the presale was called off', async () => {
        payments.set('pi_2', { ...PAID, id: 'pi_2' })
        expect(await settle.execute('pi_2')).toMatchObject({ kind: 'kept' })
        won()
        expect(await settle.execute('pi_1')).toMatchObject({ kind: 'returned', reason: 'REPEATED', purchase: { returnState: 'ASKED' } })
        expect(access.has('ana')).toBe(true)

        payments.set('pi_3', { ...PAID, id: 'pi_3', userId: 'bia', email: 'bia@example.com', disputed: true })
        await settle.execute('pi_3')
        price = { ...PRICE, calledOffAt: now }
        change({ disputed: false, disputeWon: true }, 'pi_3')
        expect(await settle.execute('pi_3')).toMatchObject({ kind: 'returned', reason: 'PRESALE', purchase: { returnState: 'ASKED' } })
      })

      it('keeps the course of a presale that was delivered, even when a later one was called off', async () => {
        purchases.set('pi_1', { ...purchases.get('pi_1')!, deliveredAt: now })
        price = { ...PRICE, calledOffAt: now }
        won()
        expect(await settle.execute('pi_1')).toMatchObject({ kind: 'kept', opened: true, course: COURSE })
        expect(purchases.get('pi_1')).toMatchObject({ returnReason: null, returnState: null })
      })

      it('asks for the return the dispute had stopped', async () => {
        payments.set('pi_2', { ...PAID, id: 'pi_2', userId: 'bia', countries: ['DE'], disputed: true })
        await settle.execute('pi_2')
        change({ disputed: false, disputeWon: true }, 'pi_2')
        await settle.execute('pi_2')
        await giveBack.execute('pi_2', ORIGIN)
        expect(ordered).toEqual([{ id: 'pi_2', attempt: 1 }])
      })
    })
  })

  describe('money that goes back by itself', () => {
    it.each([['the bill', ['DE', 'US']], ['the card', ['US', 'DE']]])('from a closed country, by %s: nothing opens, one return, one e-mail', async (_, countries) => {
      change({ countries })
      for (let i = 0; i < 2; i++) {
        expect(await settle.execute('pi_1')).toMatchObject({ kind: 'returned', reason: 'COUNTRY' })
        await giveBack.execute('pi_1', ORIGIN)
        await giveBack.tellBuyer('pi_1', ORIGIN)
      }
      expect(access.size).toBe(0)
      expect(ordered).toEqual([{ id: 'pi_1', attempt: 1 }])
      expect(outbox).toHaveLength(1)
      expect(outbox[0]).toMatchObject({ to: 'ana@example.com', subject: 'Your money is on its way back: The Sicilian' })
      expect(purchases.get('pi_1')).toMatchObject({ returnReason: 'COUNTRY', returnState: 'DONE', email: null })
    })

    it('returns nothing before the payment is confirmed', async () => {
      change({ countries: ['DE'], paid: false })
      await settle.execute('pi_1')
      await giveBack.execute('pi_1', ORIGIN)
      expect(ordered).toEqual([])
    })

    it('a second purchase of the same course: the first stays', async () => {
      payments.set('pi_2', { ...PAID, id: 'pi_2' })
      await settle.execute('pi_1')
      expect(await settle.execute('pi_2')).toMatchObject({ kind: 'returned', reason: 'REPEATED' })
      expect(await settle.execute('pi_1')).toMatchObject({ kind: 'kept', opened: true })
      await giveBack.execute('pi_2', ORIGIN)
      expect(ordered).toEqual([{ id: 'pi_2', attempt: 1 }])
      expect(access.has('ana')).toBe(true)
    })

    it('two accounts may pay with the same address', async () => {
      payments.set('pi_2', { ...PAID, id: 'pi_2', userId: 'bia' })
      await settle.execute('pi_1')
      expect(await settle.execute('pi_2')).toMatchObject({ kind: 'kept' })
    })

    it('a payment that lands after the presale was called off', async () => {
      price = { ...PRICE, calledOffAt: now }
      expect(await settle.execute('pi_1')).toMatchObject({ kind: 'returned', reason: 'PRESALE' })
      payments.set('pi_2', { ...PAID, id: 'pi_2', userId: 'bia', email: 'bia@example.com', presale: false })
      expect(await settle.execute('pi_2')).toMatchObject({ kind: 'kept' })
    })

    it('a payment of the presale that lands once the course is ready is delivered at once', async () => {
      await settle.execute('pi_1')
      expect(purchases.get('pi_1')?.deliveredAt).toBeNull()
      price = { ...PRICE, presaleAmount: null, presaleEndsOn: null, arrivesOn: null }
      payments.set('pi_2', { ...PAID, id: 'pi_2', userId: 'bia', email: 'bia@example.com' })
      expect(await settle.execute('pi_2')).toMatchObject({ kind: 'kept' })
      expect(purchases.get('pi_2')?.deliveredAt).toEqual(PAID.paidAt)
    })

    it('is not asked for when the bank of the card is already taking it', async () => {
      change({ countries: ['DE'], disputed: true })
      await settle.execute('pi_1')
      await giveBack.execute('pi_1', ORIGIN)
      expect(ordered).toEqual([])
    })

    it('a dispute opened between the decision and the order stops the order', async () => {
      change({ countries: ['DE'] })
      await settle.execute('pi_1')
      change({ disputed: true })
      await giveBack.execute('pi_1', ORIGIN)
      expect(ordered).toEqual([])
    })
  })

  describe('money that did not leave', () => {
    beforeEach(async () => {
      change({ countries: ['DE'] })
      await settle.execute('pi_1')
      refuse = 'balance_insufficient'
      await giveBack.execute('pi_1', ORIGIN)
    })

    it('is not called returned: the house hears why and the buyer is not told yet', async () => {
      await giveBack.tellBuyer('pi_1', ORIGIN)
      expect(purchases.get('pi_1')).toMatchObject({ returnState: 'ASKED', returnProblem: 'balance_insufficient', email: 'ana@example.com' })
      expect(outbox).toMatchObject([{ to: CONTACT_EMAIL, text: expect.stringContaining('não tem saldo') }])
    })

    it('is asked for again later, not at once', async () => {
      refuse = null
      await giveBack.execute('pi_1', ORIGIN)
      expect(ordered).toHaveLength(1)
      now = new Date(now.getTime() + 11 * 60_000)
      await giveBack.execute('pi_1', ORIGIN)
      expect(ordered[1]).toEqual({ id: 'pi_1', attempt: 2 })
      expect(purchases.get('pi_1')).toMatchObject({ returnState: 'DONE', returnProblem: null })
    })

    it('a reading that arrives late does not undo the money returned', async () => {
      payments.set('pi_1', { ...PAID, moneyReturn: { state: 'DONE', problem: null } })
      await settle.execute('pi_1')
      payments.set('pi_1', { ...PAID, moneyReturn: { state: 'PENDING', problem: null } })
      await settle.execute('pi_1')
      expect(purchases.get('pi_1')).toMatchObject({ returnState: 'DONE' })
      payments.set('pi_1', { ...PAID, moneyReturn: { state: 'FAILED', problem: 'lost_or_stolen_card' } })
      await settle.execute('pi_1')
      expect(purchases.get('pi_1')).toMatchObject({ returnState: 'FAILED' })
    })

    it('is not ordered again when the first order got there after all', async () => {
      change({ moneyReturn: { state: 'PENDING', problem: 'insufficient_funds' } })
      now = new Date(now.getTime() + 11 * 60_000)
      await giveBack.execute('pi_1', ORIGIN)
      expect(ordered).toHaveLength(1)
      expect(purchases.get('pi_1')).toMatchObject({ returnState: 'PENDING', returnProblem: 'insufficient_funds' })
    })
  })
})
