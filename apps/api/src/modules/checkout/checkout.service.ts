import { randomBytes } from 'crypto'
import { ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common'
import {
  CountryNotServedError,
  CourseAlreadyOwnedError,
  CourseNotForSaleError,
  OpenCheckout,
  RecordSale,
  RedeemAccessCode,
  ReturnMoney,
  SettlePayment,
  TellPresaleBuyers,
  isGuestEmail,
  isStuck,
  type IMailer,
  type RawNotice,
  type SettledPayment,
} from '@chess-openings/domain'
import { getClosedCountries, getWebOrigin, isCheckoutOpenTo } from '../../common/env'
import { PrismaAccessCodeRepository } from '../../infrastructure/repositories/prisma-access-code.repository'
import { PrismaAccountRepository } from '../../infrastructure/repositories/prisma-account.repository'
import { PrismaArrivalNoticeRepository } from '../../infrastructure/repositories/prisma-arrival-notice.repository'
import { PrismaCourseAccessRepository } from '../../infrastructure/repositories/prisma-course-access.repository'
import { PrismaCoursePriceRepository } from '../../infrastructure/repositories/prisma-course-price.repository'
import { PrismaCoursePurchaseRepository } from '../../infrastructure/repositories/prisma-course-purchase.repository'
import { PrismaCourseSaleRepository } from '../../infrastructure/repositories/prisma-course-sale.repository'
import { MAILER } from '../../infrastructure/services/mailer'
import { StripeCheckoutGateway } from '../../infrastructure/services/stripe-checkout.gateway'
import { SaleService } from '../sale/sale.service'
import type { CheckoutOutcomeDto, CheckoutPageDto, OpenCheckoutDto } from './dto/checkout.dto'

export interface Buyer {
  userId: string
  email: string
  role: string
}

function toHttp(error: unknown): unknown {
  if (error instanceof CourseNotForSaleError) return new NotFoundException({ code: 'COURSE_NOT_FOR_SALE', message: error.message })
  if (error instanceof CountryNotServedError) {
    return new ForbiddenException({ code: error.problem === 'CLOSED' ? 'COUNTRY_CLOSED' : 'CARD_NOT_SERVED', message: error.message })
  }
  if (error instanceof CourseAlreadyOwnedError) return new ConflictException({ code: 'COURSE_ALREADY_OWNED', message: error.message })
  return error
}

// What went wrong with Stripe or the mail server, by its code only: the text may quote a key or an address.
function failureOf(error: unknown): string {
  const { code, type, name } = (error ?? {}) as { code?: unknown; type?: unknown; name?: unknown }
  return [type ?? name, code].filter((part) => typeof part === 'string').join(' ') || 'unknown'
}

// Composition root of the house's own checkout.
@Injectable()
export class CheckoutService {
  private readonly logger = new Logger('Checkout')
  private readonly openCheckout: OpenCheckout
  private readonly settlePayment: SettlePayment
  private readonly returnMoney: ReturnMoney
  private readonly tellPresaleBuyers: TellPresaleBuyers
  private finishing = false
  private telling = false

  constructor(
    private readonly gateway: StripeCheckoutGateway,
    private readonly sales: SaleService,
    prices: PrismaCoursePriceRepository,
    purchases: PrismaCoursePurchaseRepository,
    saleRepo: PrismaCourseSaleRepository,
    access: PrismaCourseAccessRepository,
    codes: PrismaAccessCodeRepository,
    accounts: PrismaAccountRepository,
    notices: PrismaArrivalNoticeRepository,
    @Inject(MAILER) mailer: IMailer,
  ) {
    this.openCheckout = new OpenCheckout(prices, saleRepo, access, gateway, getClosedCountries)
    this.settlePayment = new SettlePayment(
      gateway,
      purchases,
      access,
      accounts,
      new RecordSale(saleRepo, (size) => randomBytes(size)),
      new RedeemAccessCode(codes, access),
      getClosedCountries,
    )
    this.returnMoney = new ReturnMoney(gateway, purchases, this.settlePayment, saleRepo, mailer)
    this.tellPresaleBuyers = new TellPresaleBuyers(notices, mailer)
  }

  async open({ course, country, language }: OpenCheckoutDto, user: Buyer | null): Promise<CheckoutPageDto> {
    if (!isCheckoutOpenTo(user?.role)) throw toHttp(new CourseNotForSaleError())
    const buyer = user && !isGuestEmail(user.email) ? { userId: user.userId, email: user.email } : null
    try {
      return await this.openCheckout.execute({ course, country, language, buyer, webOrigin: getWebOrigin() })
    } catch (error) {
      const http = toHttp(error)
      if (http !== error) throw http
      this.logger.error(`${course}: the page to pay did not open (${failureOf(error)}).`)
      throw new ServiceUnavailableException({ code: 'CHECKOUT_UNAVAILABLE', message: 'The payment page did not open.' })
    }
  }

  async comeBack(checkoutId: string): Promise<CheckoutOutcomeDto> {
    const waiting: CheckoutOutcomeDto = { status: 'WAITING', course: null, code: null, reason: null }
    if (!isCheckoutOpenTo('ADMIN')) throw new NotFoundException({ code: 'CHECKOUT_NOT_FOUND', message: 'No such purchase.' })
    const paymentId = await this.gateway.paymentOf(checkoutId)
    const settled = paymentId ? await this.settle(paymentId) : null
    if (!settled || settled.kind === 'unknown') throw new NotFoundException({ code: 'CHECKOUT_NOT_FOUND', message: 'No such purchase.' })
    if (settled.kind === 'waiting') return waiting
    if (settled.kind === 'returned') return { status: 'RETURNED', course: settled.course, code: null, reason: settled.reason }
    return settled.opened
      ? { status: 'OPENED', course: settled.course, code: null, reason: null }
      : { status: 'CODE', course: settled.course, code: settled.code, reason: null }
  }

  async takeNotice(raw: RawNotice): Promise<void> {
    const notice = this.gateway.readNotice(raw)
    if (notice.kind === 'off') throw new NotFoundException()
    if (notice.kind === 'forged') {
      this.logger.warn('Notice refused: the signature does not match.')
      throw new UnauthorizedException()
    }
    if (notice.kind === 'payment') await this.settle(notice.paymentId)
  }

  // The answer does not wait for e-mails nor for the money to go back.
  private async settle(paymentId: string): Promise<SettledPayment> {
    const settled = await this.settlePayment.execute(paymentId)
    if (settled.kind === 'kept') void this.sales.settle(settled.key)
    if (settled.kind === 'returned') void this.finishReturn(paymentId, settled)
    if ('key' in settled) this.logger.log(`${paymentId}: ${settled.kind === 'kept' ? 'kept' : `returned (${settled.reason})`}`)
    return settled
  }

  // Nobody waits for it, so it never throws; what fails is tried again by the scheduler.
  private async finishReturn(paymentId: string, settled?: SettledPayment): Promise<void> {
    try {
      if (settled?.kind === 'returned' && isStuck(settled.purchase)) await this.returnMoney.tellHouse(settled.purchase, getWebOrigin())
      await this.returnMoney.execute(paymentId, getWebOrigin())
      await this.returnMoney.tellBuyer(paymentId, getWebOrigin())
    } catch (error) {
      this.logger.error(`${paymentId}: the return did not finish (${failureOf(error)}).`)
    }
  }

  // The returns left halfway (Stripe out of reach, no balance, a deploy in the middle) and those of a
  // presale called off. One at a time, until there is none to ask for: each one asked for leaves the
  // list for a while, whatever Stripe answers. Never throws: the admin's button does not wait for it.
  async finishReturns(): Promise<void> {
    if (!isCheckoutOpenTo('ADMIN') || this.finishing) return
    this.finishing = true
    const tried = new Set<string>()
    try {
      let pending = [...(await this.returnMoney.findToAsk()), ...(await this.returnMoney.findToTell())]
      while (pending.length > 0) {
        for (const paymentId of pending) {
          tried.add(paymentId)
          await this.finishReturn(paymentId)
        }
        // Tried and still there: the database refused the turn. The next run of the scheduler sees to it.
        pending = (await this.returnMoney.findToAsk()).filter((paymentId) => !tried.has(paymentId))
      }
    } catch (error) {
      this.logger.error(`Pending returns stopped (${failureOf(error)}).`)
    } finally {
      this.finishing = false
    }
  }

  // Marks who hears that the course arrived; the e-mails leave after the answer.
  async askToTellBuyers(course: string, unsure: boolean): Promise<void> {
    await this.tellPresaleBuyers.ask(course, { unsure })
    void this.tellBuyers()
  }

  // The notices asked for that did not leave yet, one at a time. Each is tried once per run: what
  // failed, or was cut by a deploy, is for the scheduler. Never throws.
  async tellBuyers(): Promise<void> {
    if (this.telling) return
    this.telling = true
    const tried = new Set<string>()
    try {
      const untried = async () => (await this.tellPresaleBuyers.findToTell()).filter(({ paymentId }) => !tried.has(paymentId))
      for (let next = await untried(); next.length > 0; next = await untried()) {
        for (const purchase of next) {
          tried.add(purchase.paymentId)
          await this.tellPresaleBuyers
            .execute({ ...purchase, webOrigin: getWebOrigin() })
            .catch((error: unknown) => this.logger.error(`${purchase.paymentId}: the notice that the course arrived did not leave (${failureOf(error)}).`))
        }
      }
    } catch (error) {
      this.logger.error(`The notices that a course arrived stopped (${failureOf(error)}).`)
    } finally {
      this.telling = false
    }
  }
}
