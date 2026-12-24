import type { RandomBytes } from '../entities/AccessCode'
import { applyNotice, courseDeliveryEmail, linkSale, redeemLink, type CourseSale, type SaleKey, type SaleNotice, type SalesPlatform } from '../entities/CourseSale'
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
    const course = await this.sales.findCourseOf(notice.platform, notice.productId)
    return this.sales.change(notice, (current) => applyNotice(current, notice, course, this.randomBytes))
  }
}

// Says which course a product opens. Sales already approved get their code. Their buyers' e-mails were not
// kept, so the admin sends each link, or has the platform send the notice again.
export class LinkSoldProduct {
  constructor(
    private readonly sales: ICourseSaleRepository,
    private readonly randomBytes: RandomBytes,
  ) {}

  async execute({ platform, productId, course }: { platform: SalesPlatform; productId: string; course: string }): Promise<number> {
    if (!(await this.sales.courseTitle(course))) throw new CourseNotFoundError(course)
    await this.sales.linkProduct(platform, productId, course)
    const waiting = await this.sales.findWithoutCode(platform, productId)
    for (const key of waiting) {
      await this.sales.change(key, (current) => {
        if (!current) throw new SaleNotFoundError()
        return linkSale(current, course, this.randomBytes)
      })
    }
    return waiting.length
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

// Sends the buyer the link that opens the course. `email` replaces the one kept, for a buyer who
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

    const mail = courseDeliveryEmail(course.language, { courseName: course.name, code: sale.code, link: redeemLink(webOrigin, sale.code) })
    await this.mailer.send({ to, ...mail })
    await this.sales.setDelivery(key, to, this.now())
  }
}
