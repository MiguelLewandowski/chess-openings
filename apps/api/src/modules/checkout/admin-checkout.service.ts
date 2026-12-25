import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import {
  CallOffPresale,
  CourseNotFoundError,
  CourseNotReadyError,
  CoursePriceInvalidError,
  EditCoursePrice,
  NoPresaleToCallOffError,
  PresaleBeingReturnedError,
  PresaleChangedError,
  PresaleDeliveryUnconfirmedError,
  PresaleOwedError,
  noticeStep,
  type CoursePrice,
  type PresaleTally,
} from '@chess-openings/domain'
import { getPublicApiUrl, getStripeAccount, getStripeWebhookSecret, isCheckoutOpenTo } from '../../common/env'
import { CatalogCache } from '../../infrastructure/catalog.cache'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaArrivalNoticeRepository, TOLD_OF_ARRIVAL } from '../../infrastructure/repositories/prisma-arrival-notice.repository'
import { PrismaCourseOfferRepository } from '../../infrastructure/repositories/prisma-course-offer.repository'
import { PRICE_COLUMNS, PrismaCoursePriceRepository } from '../../infrastructure/repositories/prisma-course-price.repository'
import { PrismaCoursePurchaseRepository } from '../../infrastructure/repositories/prisma-course-purchase.repository'
import { CheckoutService } from './checkout.service'
import type { AdminCheckoutDto, ArrivalDto, EditPriceDto, PresaleDto, RetriedDto } from './dto/admin-checkout.dto'

const LISTED_RETURNS = 100

function toHttp(error: unknown): unknown {
  const conflict = (code: string) => new ConflictException({ code, message: (error as Error).message })
  if (error instanceof CourseNotFoundError) return new NotFoundException({ code: 'COURSE_NOT_FOUND', message: error.message })
  if (error instanceof CoursePriceInvalidError) return new BadRequestException({ code: 'PRICE_INVALID', message: error.message })
  if (error instanceof PresaleOwedError) return conflict('PRESALE_OWED')
  if (error instanceof PresaleDeliveryUnconfirmedError) return conflict('PRESALE_DELIVERY')
  if (error instanceof PresaleBeingReturnedError) return conflict('PRESALE_BEING_RETURNED')
  if (error instanceof PresaleChangedError) return conflict('PRESALE_CHANGED')
  if (error instanceof CourseNotReadyError) return conflict('COURSE_NOT_READY')
  if (error instanceof NoPresaleToCallOffError) return conflict('NO_PRESALE')
  return error
}

// Composition root of the price use cases, plus the admin reads (CQRS-lite).
@Injectable()
export class AdminCheckoutService {
  private readonly editPrice: EditCoursePrice
  private readonly callOffPresale: CallOffPresale

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogCache,
    private readonly checkout: CheckoutService,
    private readonly purchases: PrismaCoursePurchaseRepository,
    private readonly notices: PrismaArrivalNoticeRepository,
    prices: PrismaCoursePriceRepository,
    offers: PrismaCourseOfferRepository,
  ) {
    this.editPrice = new EditCoursePrice(prices, purchases, offers)
    this.callOffPresale = new CallOffPresale(prices, purchases)
  }

  prices(): Promise<CoursePrice[]> {
    return this.prisma.coursePrice.findMany({ select: PRICE_COLUMNS })
  }

  async setPrice(course: string, input: EditPriceDto | null): Promise<CoursePrice | null> {
    try {
      return await this.editPrice.execute(
        course,
        input && { amount: input.amount, presaleAmount: input.presaleAmount ?? null, presaleEndsOn: input.presaleEndsOn ?? null, arrivesOn: input.arrivesOn ?? null },
        { delivered: input?.delivered ?? false },
      )
    } catch (error) {
      throw toHttp(error)
    } finally {
      this.catalog.clear()
    }
  }

  async callOff(course: string, agreed: PresaleTally): Promise<void> {
    if (!isCheckoutOpenTo('ADMIN')) throw new ConflictException({ code: 'CHECKOUT_OFF', message: 'Stripe is not set up here.' })
    try {
      await this.callOffPresale.execute(course, agreed)
    } catch (error) {
      throw toHttp(error)
    }
    this.catalog.clear()
    void this.checkout.finishReturns()
  }

  async tellBuyers(course: string, unsure: boolean): Promise<void> {
    try {
      await this.checkout.askToTellBuyers(course, unsure)
    } catch (error) {
      throw toHttp(error)
    }
  }

  async retry(): Promise<RetriedDto> {
    const retried = await this.purchases.retryStuckReturns()
    void this.checkout.finishReturns()
    return { retried }
  }

  async read(): Promise<AdminCheckoutDto> {
    const account = getStripeAccount()
    const api = getPublicApiUrl()
    const back = { paymentId: true, course: true, amount: true, currency: true, paidAt: true, disputed: true, returnReason: true, returnState: true, returnProblem: true } as const
    const unfinished = { returnState: { in: ['ASKED' as const, 'PENDING' as const, 'FAILED' as const] } }
    const [presales, count, waiting, settled] = await Promise.all([
      this.presales(),
      this.prisma.coursePurchase.count({ where: unfinished }),
      this.prisma.coursePurchase.findMany({ where: unfinished, orderBy: { paidAt: 'asc' }, take: LISTED_RETURNS, select: back }),
      this.prisma.coursePurchase.findMany({
        where: { OR: [{ returnState: 'DONE' }, { returnState: null, disputed: true }] },
        orderBy: { updatedAt: 'desc' },
        take: LISTED_RETURNS,
        select: back,
      }),
    ])
    return {
      mode: account ? (account.live ? 'LIVE' : 'TEST') : 'OFF',
      noticesReady: getStripeWebhookSecret() !== null,
      noticeUrl: api && `${api}/sale-notices/stripe`,
      presales,
      unfinished: count,
      returns: [...waiting, ...settled],
    }
  }

  private async presales(): Promise<PresaleDto[]> {
    const [prices, returned] = await Promise.all([
      this.prisma.coursePrice.findMany({
        where: { OR: [{ arrivesOn: { not: null } }, { calledOffAt: { not: null } }] },
        orderBy: { course: 'asc' },
        select: { course: true, currency: true, arrivesOn: true, calledOffAt: true },
      }),
      this.prisma.coursePurchase.groupBy({ by: ['course', 'returnState'], where: { returnReason: 'PRESALE', returnState: { not: null } }, _count: { _all: true }, _sum: { amount: true } }),
    ])
    const tally = (rows: { _count: { _all: number }; _sum: { amount: number | null } }[]): PresaleTally => ({
      count: rows.reduce((sum, row) => sum + row._count._all, 0),
      total: rows.reduce((sum, row) => sum + (row._sum.amount ?? 0), 0),
    })
    const waiting = await Promise.all(prices.map(({ course }) => this.purchases.tallyPresale(course)))
    const promised = prices.map((price, i) => {
      const back = returned.filter((row) => row.course === price.course)
      return {
        ...price,
        arrival: null,
        waiting: waiting[i],
        returned: tally(back.filter((row) => row.returnState === 'DONE')),
        notReturned: tally(back.filter((row) => row.returnState !== 'DONE')),
      }
    })
    const none: PresaleTally = { count: 0, total: 0 }
    const arrived = [...(await this.arrivals(prices.map(({ course }) => course)))].map(
      ([course, arrival]): PresaleDto => ({ course, currency: 'USD', arrivesOn: null, calledOffAt: null, arrival, waiting: none, returned: none, notReturned: none }),
    )
    return [...arrived, ...promised]
  }
  // The courses bought in a presale that are no longer promised for a day, and who was told.
  private async arrivals(promised: string[]): Promise<Map<string, ArrivalDto>> {
    const purchases = await this.prisma.coursePurchase.findMany({
      where: { ...TOLD_OF_ARRIVAL, course: { notIn: promised } },
      orderBy: { course: 'asc' },
      select: { course: true, arrivalAskedAt: true, arrivalSendingAt: true, arrivalFailedAt: true, arrivalToldAt: true },
    })
    const now = new Date()
    const steps = { TO_TELL: 'toTell', SENDING: 'sending', FAILED: 'failed', UNSURE: 'unsure', TOLD: 'told' } as const
    const courses = new Map<string, ArrivalDto>()
    for (const { course, ...times } of purchases) {
      const arrival = courses.get(course) ?? { ready: (await this.notices.findArrived(course)) !== null, toTell: 0, sending: 0, failed: 0, unsure: 0, told: 0 }
      arrival[steps[noticeStep(times, now)]]++
      courses.set(course, arrival)
    }
    return courses
  }
}
