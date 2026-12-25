import type { RandomBytes } from '../entities/AccessCode'
import { applyNotice, courseDeliveryEmail, courseLink, linkSale, redeemLink, siteIn, type CourseSale, type SaleKey, type SaleNotice, type NoticePlatform } from '../entities/CourseSale'
import { CONTACT_EMAIL } from '../entities/PreviewNote'
import { saleAlertEmail, unreadableNoticeEmail, type SaleAlertReason, type UnreadableNotice } from '../entities/SaleAlert'
import type { ICourseSaleRepository } from '../repositories/ICourseSaleRepository'
import type { IMailer } from '../services/IMailer'
import { CourseNotFoundError } from './ManageCourseAccess'

// A notice of the platform: records the sale and, once, the code that opens the course; a refund
// takes the access back. The e-mail goes apart (SendCourseCode): a slow mail server must not hold
// the answer the platform waits for.
export class RecordSale {
  constructor(
    private readonly sales: ICourseSaleRepository,
    private readonly randomBytes: RandomBytes,
  ) {}

  async execute(notice: SaleNotice): Promise<CourseSale> {
    const course = notice.platform === 'STRIPE' ? notice.productId : await this.sales.findCourseOf(notice.platform, notice.productId)
    return this.sales.change(notice, (current) => applyNotice(current, notice, course, this.randomBytes))
  }
}

// Says which course a product opens. Sales already approved get their code; SettleSale sends it.
export class LinkSoldProduct {
  constructor(
    private readonly sales: ICourseSaleRepository,
    private readonly randomBytes: RandomBytes,
  ) {}

  async execute({ platform, productId, course }: { platform: NoticePlatform; productId: string; course: string }): Promise<SaleKey[]> {
    if (!(await this.sales.courseTitle(course))) throw new CourseNotFoundError(course)
    await this.sales.linkProduct(platform, productId, course)
    const waiting = await this.sales.findWithoutCode(platform, productId)
    for (const key of waiting) {
      await this.sales.change(key, (current) => {
        if (!current) throw new SaleNotFoundError()
        return linkSale(current, course, this.randomBytes)
      })
    }
    return waiting
  }
}

export class SaleNotFoundError extends Error {
  constructor() {
    super('Este pedido não existe.')
    this.name = 'SaleNotFoundError'
  }
}

export class SaleNotDeliverableError extends Error {
  constructor() {
    super('Este pedido não tem código para enviar, ou falta o e-mail.')
    this.name = 'SaleNotDeliverableError'
  }
}

// Sends the buyer the link that opens the course: by the code, or the course itself when it is in the
// buyer's account already. `email` replaces the one kept, for a buyer who
// typed theirs wrong.
export class SendCourseCode {
  constructor(
    private readonly sales: ICourseSaleRepository,
    private readonly mailer: IMailer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({ key, webOrigin, email }: { key: SaleKey; webOrigin: string; email?: string }): Promise<void> {
    const sale = await this.sales.find(key)
    if (!sale) throw new SaleNotFoundError()
    const to = email ?? sale.email
    const course = sale.course ? await this.sales.courseTitle(sale.course) : null
    if (!to || !sale.code || !course || sale.status === 'REVERSED') throw new SaleNotDeliverableError()

    const [opened, bought] = await Promise.all([this.sales.isOpened(key), this.sales.boughtHere(key)])
    // Sold elsewhere, all that is known of the buyer's language is the course's.
    const site = bought ? siteIn(bought.language, webOrigin) : webOrigin
    const mail = courseDeliveryEmail(bought?.language ?? course.language, {
      courseName: course.name,
      code: opened ? null : sale.code,
      link: opened && sale.course ? courseLink(site, sale.course) : redeemLink(site, sale.code),
      // Another presale may be open by now: this buyer has the whole course.
      arrivesOn: bought?.delivered ? null : course.arrivesOn,
      soldByHouse: key.platform === 'STRIPE',
    })
    await this.mailer.send({ to, ...mail })
    await this.sales.setDelivery(key, to, this.now())
  }
}

const MINUTE_MS = 60 * 1000
// Longer than the mailer's slowest try.
const DELIVERY_TURN_MS = 10 * MINUTE_MS
const SETTLE_AFTER_MS = 5 * MINUTE_MS

export const salesPageOf = (webOrigin: string) => `${webOrigin.replace(/\/+$/, '')}/admin/vendas`

// What went wrong, for the log. Nothing: the code left, or the house was told why not.
export interface SettleFailures {
  codeNotSent?: unknown
  houseNotTold?: unknown
}

// Whoever paid gets the code, or the house hears why, once per order and reason. Safe to repeat and
// to run twice at the same time.
export class SettleSale {
  constructor(
    private readonly sales: ICourseSaleRepository,
    private readonly sendCourseCode: SendCourseCode,
    private readonly mailer: IMailer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({ key, webOrigin }: { key: SaleKey; webOrigin: string }): Promise<SettleFailures> {
    const sale = await this.sales.find(key)
    if (!sale || sale.status === 'REVERSED' || sale.emailedAt) return {}
    if (!sale.code) return this.tellHouse(key, 'UNLINKED', webOrigin)
    if (!sale.email) return this.tellHouse(key, 'NO_EMAIL', webOrigin)

    const now = this.now()
    if (!(await this.sales.claimDelivery(key, now, new Date(now.getTime() - DELIVERY_TURN_MS)))) return {}
    try {
      await this.sendCourseCode.execute({ key, webOrigin })
      return {}
    } catch (codeNotSent) {
      await this.sales.releaseDelivery(key)
      return { codeNotSent, ...(await this.tellHouse(key, 'MAIL_NOT_SENT', webOrigin)) }
    }
  }

  // The sales nobody finished: the process died in the middle, or the mail server was down and not
  // even the warning left.
  findUnsettled(): Promise<SaleKey[]> {
    return this.sales.findUnsettled(new Date(this.now().getTime() - SETTLE_AFTER_MS))
  }

  private async tellHouse(key: SaleKey, reason: SaleAlertReason, webOrigin: string): Promise<SettleFailures> {
    if (!(await this.sales.claimAlert(key, reason))) return {}
    try {
      await this.mailer.send({ to: CONTACT_EMAIL, ...saleAlertEmail(reason, key, salesPageOf(webOrigin)) })
      return {}
    } catch (houseNotTold) {
      await this.sales.releaseAlert(key, reason)
      return { houseNotTold }
    }
  }
}

const UNREADABLE_EVERY_MS = 60 * MINUTE_MS

// A true notice the app could not read belongs to no order, so it is told once an hour at most. The
// last time is kept in memory: a restart costs one repeated e-mail.
export class WarnUnreadableNotice {
  private readonly toldAt = new Map<NoticePlatform, number>()

  constructor(
    private readonly mailer: IMailer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(notice: UnreadableNotice, webOrigin: string): Promise<void> {
    const { platform } = notice
    const now = this.now().getTime()
    if (now - (this.toldAt.get(platform) ?? -Infinity) < UNREADABLE_EVERY_MS) return
    this.toldAt.set(platform, now)
    try {
      await this.mailer.send({ to: CONTACT_EMAIL, ...unreadableNoticeEmail(notice, salesPageOf(webOrigin)) })
    } catch (error) {
      this.toldAt.delete(platform)
      throw error
    }
  }
}
