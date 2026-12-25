import { countryProblem, priceNow, type CountryProblem } from '../entities/CoursePrice'
import { applyPayment, isKept, moneyReturnedEmail, returnStuckEmail, type CoursePurchase, type ReturnReason } from '../entities/CoursePurchase'
import type { SaleKey } from '../entities/CourseSale'
import type { Language } from '../entities/Language'
import { CONTACT_EMAIL } from '../entities/PreviewNote'
import type { IAccountRepository } from '../repositories/IAccountRepository'
import type { ICourseAccessRepository } from '../repositories/ICourseAccessRepository'
import type { ICoursePriceRepository } from '../repositories/ICoursePriceRepository'
import type { ICoursePurchaseRepository } from '../repositories/ICoursePurchaseRepository'
import type { ICourseSaleRepository } from '../repositories/ICourseSaleRepository'
import { CheckoutRefusedError, type ICheckoutGateway } from '../services/ICheckoutGateway'
import type { IMailer } from '../services/IMailer'
import { salesPageOf, type RecordSale } from './DeliverCourseSale'
import { AccessCodeExhaustedError, AccessCodeRefundedError, type RedeemAccessCode } from './RedeemAccessCode'

export class CourseNotForSaleError extends Error {
  constructor() {
    super('Este curso não está à venda agora.')
    this.name = 'CourseNotForSaleError'
  }
}

export class CountryNotServedError extends Error {
  constructor(readonly problem: CountryProblem) {
    super(problem === 'CLOSED' ? 'Ainda não vendemos para este país.' : 'Cartão brasileiro ainda não paga este curso, que é cobrado em dólar.')
    this.name = 'CountryNotServedError'
  }
}

export class CourseAlreadyOwnedError extends Error {
  constructor() {
    super('Você já tem este curso.')
    this.name = 'CourseAlreadyOwnedError'
  }
}

export interface OpenCheckoutInput {
  course: string
  // The one the buyer says they live in.
  country: string
  language: Language
  // null: no account, or a guest one, which lives in a cookie and would lose the course with it.
  buyer: { userId: string; email: string } | null
  webOrigin: string
}

// Everything that can stop a purchase is said here, before the card. The price is the house's, never
// what the browser sent.
export class OpenCheckout {
  constructor(
    private readonly prices: ICoursePriceRepository,
    private readonly sales: ICourseSaleRepository,
    private readonly access: ICourseAccessRepository,
    private readonly gateway: ICheckoutGateway,
    private readonly closedCountries: () => readonly string[],
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({ course, country, language, buyer, webOrigin }: OpenCheckoutInput): Promise<{ url: string }> {
    const [price, sellable, title] = await Promise.all([this.prices.find(course), this.prices.isSellable(course), this.sales.courseTitle(course)])
    const today = priceNow(price, this.now())
    if (!today || !sellable || !title) throw new CourseNotForSaleError()
    const problem = countryProblem(country, today.currency, this.closedCountries())
    if (problem) throw new CountryNotServedError(problem)
    if (buyer && (await this.access.hasAccess(buyer.userId, course))) throw new CourseAlreadyOwnedError()

    const { currency, amount, arrivesOn } = today
    return this.gateway.open({ course, courseName: title.name, language, currency, amount, presale: arrivesOn !== null, buyer, webOrigin })
  }
}

export type SettledPayment =
  // Not a payment of a course, or no such payment.
  | { kind: 'unknown' }
  // The bank has not answered yet.
  | { kind: 'waiting' }
  // `opened`: the course is already in the account of whoever bought it.
  | { kind: 'kept'; key: SaleKey; course: string; code: string | null; opened: boolean }
  | { kind: 'returned'; key: SaleKey; course: string; reason: ReturnReason | 'DISPUTED'; purchase: CoursePurchase }

// Brings a payment and its course into line with what the payment company says now. Run by every notice
// and by the buyer's way back, in any order, as many times as they come.
export class SettlePayment {
  constructor(
    private readonly gateway: ICheckoutGateway,
    private readonly purchases: ICoursePurchaseRepository,
    private readonly access: ICourseAccessRepository,
    private readonly accounts: IAccountRepository,
    private readonly recordSale: RecordSale,
    private readonly redeem: RedeemAccessCode,
    private readonly closedCountries: () => readonly string[],
  ) {}

  async execute(paymentId: string): Promise<SettledPayment> {
    const found = await this.gateway.find(paymentId)
    if (!found) return { kind: 'unknown' }
    if (!found.paid) return { kind: 'waiting' }

    // The account may have been deleted meanwhile: the code then reaches the buyer by e-mail.
    const userId = found.userId && (await this.accounts.find(found.userId)) ? found.userId : null
    const payment = { ...found, userId }
    const { course } = payment
    // Only counts the first time: later on this very purchase is what opened the course.
    const opened = userId !== null && (await this.access.hasAccess(userId, course))
    const purchase = await this.purchases.record(payment, (current, seen) =>
      applyPayment(current, payment, { closedCountries: this.closedCountries(), alreadyHasCourse: opened || seen.bought, presaleCalledOff: seen.presaleCalledOff, courseReady: seen.courseReady }),
    )

    const key: SaleKey = { platform: 'STRIPE', orderId: paymentId, productId: course }
    if (!isKept(purchase)) {
      await this.recordSale.execute({ ...key, status: 'REVERSED', email: null })
      return { kind: 'returned', key, course, reason: purchase.returnReason ?? 'DISPUTED', purchase }
    }
    const status = payment.disputeWon ? 'REINSTATED' : 'APPROVED'
    const { code } = await this.recordSale.execute({ ...key, status, email: purchase.email })
    return { kind: 'kept', key, course, code, opened: userId !== null && code !== null && (await this.openWith(code, userId)) }
  }

  // The code may be spent by then: the buyer passed the e-mail on, or an administrator took the access
  // back. Nothing to repeat, so it is no error of the notice.
  private async openWith(code: string, userId: string): Promise<boolean> {
    try {
      await this.redeem.execute({ userId, isGuest: false, code })
      return true
    } catch (error) {
      if (error instanceof AccessCodeExhaustedError || error instanceof AccessCodeRefundedError) return false
      throw error
    }
  }
}

const MINUTE_MS = 60 * 1000
// Longer than the slowest answer of the payment company; also how long a refused return waits.
const RETURN_TURN_MS = 10 * MINUTE_MS
const STUCK_EVERY_MS = 60 * MINUTE_MS

// Sends back the money of a purchase that asked for it. Never twice: only one process has the turn, the
// payment is read again before asking, and the company itself refuses to return more than was paid.
export class ReturnMoney {
  private toldAt = -Infinity

  constructor(
    private readonly gateway: ICheckoutGateway,
    private readonly purchases: ICoursePurchaseRepository,
    private readonly settle: SettlePayment,
    private readonly sales: ICourseSaleRepository,
    private readonly mailer: IMailer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(paymentId: string, webOrigin: string): Promise<void> {
    const now = this.now()
    const attempt = await this.purchases.claimReturn(paymentId, now, new Date(now.getTime() - RETURN_TURN_MS))
    if (attempt === null) return
    const payment = await this.gateway.find(paymentId)
    // PENDING and DONE need no second order; a failed one does.
    if (payment && !payment.disputed && (!payment.moneyReturn || payment.moneyReturn.state === 'FAILED')) {
      try {
        await this.gateway.returnMoney(paymentId, attempt)
      } catch (error) {
        if (!(error instanceof CheckoutRefusedError)) throw error
        await this.purchases.setReturnProblem(paymentId, error.problem)
        await this.tellHouse({ paymentId, returnState: 'ASKED', returnProblem: error.problem }, webOrigin)
        return
      }
    }
    await this.settle.execute(paymentId)
  }

  // Once the money left, and never before: a return waiting for balance is not a return.
  async tellBuyer(paymentId: string, webOrigin: string): Promise<void> {
    const purchase = await this.purchases.claimReturnMail(paymentId, this.now())
    if (!purchase?.email || !purchase.returnReason || purchase.returnReason === 'BY_HAND') return
    try {
      const course = await this.sales.courseTitle(purchase.course)
      const mail = moneyReturnedEmail(purchase.language, { courseName: course?.name ?? purchase.course, reason: purchase.returnReason, link: webOrigin })
      await this.mailer.send({ to: purchase.email, ...mail })
    } catch (error) {
      await this.purchases.releaseReturnMail(paymentId)
      throw error
    }
    await this.purchases.forgetEmail(paymentId)
  }

  // Whoever paid has neither the course nor the money: once an hour at most, because a presale being
  // returned without balance stops on every purchase at once. Kept in memory: a restart costs one e-mail.
  async tellHouse(stuck: Pick<CoursePurchase, 'paymentId' | 'returnState' | 'returnProblem'>, webOrigin: string): Promise<void> {
    const now = this.now().getTime()
    if (now - this.toldAt < STUCK_EVERY_MS) return
    this.toldAt = now
    try {
      await this.mailer.send({ to: CONTACT_EMAIL, ...returnStuckEmail(stuck, salesPageOf(webOrigin)) })
    } catch (error) {
      this.toldAt = -Infinity
      throw error
    }
  }

  findToAsk(): Promise<string[]> {
    return this.purchases.findReturnsToAsk(new Date(this.now().getTime() - RETURN_TURN_MS))
  }

  findToTell(): Promise<string[]> {
    return this.purchases.findReturnsToTell()
  }
}
