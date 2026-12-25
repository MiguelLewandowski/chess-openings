import { randomBytes } from 'crypto'
import { ConflictException, Inject, Injectable, Logger, NotFoundException, UnauthorizedException, UnprocessableEntityException } from '@nestjs/common'
import {
  CourseNotFoundError,
  LinkSoldProduct,
  RecordSale,
  SaleNotDeliverableError,
  SaleNotFoundError,
  SendCourseCode,
  SettleSale,
  WarnUnreadableNotice,
  metricsDay,
  monthRange,
  type IMailer,
  type ISaleNoticeReader,
  type RawNotice,
  type NoticePlatform,
  type SaleKey,
} from '@chess-openings/domain'
import { getHotmartWebhookToken, getKiwifyWebhookToken, getPublicApiUrl, getWebOrigin } from '../../common/env'
import { PrismaService } from '../../infrastructure/prisma.service'
import { tallySales } from '../../infrastructure/sale-tally.query'
import { PrismaCourseSaleRepository } from '../../infrastructure/repositories/prisma-course-sale.repository'
import { MAILER } from '../../infrastructure/services/mailer'
import { HotmartNoticeReader, KiwifyNoticeReader } from '../../infrastructure/services/sale-notice-readers'
import type { LinkProductDto, SalesDto, SendCodeDto } from './dto/sale.dto'

const LISTED_SALES = 300

function toHttp(error: unknown): unknown {
  if (error instanceof CourseNotFoundError) return new NotFoundException({ code: 'COURSE_NOT_FOUND', message: error.message })
  if (error instanceof SaleNotFoundError) return new NotFoundException({ code: 'SALE_NOT_FOUND', message: error.message })
  if (error instanceof SaleNotDeliverableError) return new ConflictException({ code: 'SALE_NOT_DELIVERABLE', message: error.message })
  return error
}

// What went wrong with an e-mail, without its text: the mail server's answer may quote the address.
function mailFailure(error: unknown): string {
  if (error instanceof SaleNotDeliverableError || error instanceof SaleNotFoundError) return error.name
  const { code, responseCode } = (error ?? {}) as { code?: unknown; responseCode?: unknown }
  return [code, responseCode].filter((part) => typeof part === 'string' || typeof part === 'number').join(' ') || 'unknown'
}

// Composition root of the sales use cases, plus the admin read (CQRS-lite).
@Injectable()
export class SaleService {
  private readonly logger = new Logger('Sales')
  private readonly readers: Record<NoticePlatform, ISaleNoticeReader>
  private readonly recordSale: RecordSale
  private readonly linkSoldProduct: LinkSoldProduct
  private readonly sendCourseCode: SendCourseCode
  private readonly settleSale: SettleSale
  private readonly warnUnreadable: WarnUnreadableNotice

  constructor(
    private readonly prisma: PrismaService,
    sales: PrismaCourseSaleRepository,
    hotmart: HotmartNoticeReader,
    kiwify: KiwifyNoticeReader,
    @Inject(MAILER) mailer: IMailer,
  ) {
    this.readers = { HOTMART: hotmart, KIWIFY: kiwify }
    this.recordSale = new RecordSale(sales, (size) => randomBytes(size))
    this.linkSoldProduct = new LinkSoldProduct(sales, (size) => randomBytes(size))
    this.sendCourseCode = new SendCourseCode(sales, mailer)
    this.settleSale = new SettleSale(sales, this.sendCourseCode, mailer)
    this.warnUnreadable = new WarnUnreadableNotice(mailer)
  }

  async receive(platform: NoticePlatform, raw: RawNotice): Promise<void> {
    const read = this.readers[platform].read(raw)
    if (read.kind === 'off') throw new NotFoundException()
    if (read.kind === 'forged') {
      this.logger.warn(`${platform} notice refused: the signature does not match.`)
      throw new UnauthorizedException()
    }
    if (read.kind === 'unreadable') {
      this.logger.warn(`${platform} notice refused: could not read "${read.field}".`)
      void this.warnUnreadable
        .execute({ platform, field: read.field, fields: read.fields }, getWebOrigin())
        .catch((error: unknown) => this.logger.error(`${platform}: the house was not told about an unreadable notice (${mailFailure(error)}).`))
      throw new UnprocessableEntityException({ code: 'NOTICE_UNREADABLE', message: `Could not read "${read.field}".` })
    }
    if (read.kind === 'ignored') return

    const sale = await this.recordSale.execute(read.notice)
    this.logger.log(`${platform} ${sale.orderId}: ${sale.status}${sale.course ? '' : ', product not linked to a course'}`)
    // After the answer: the platform gives up on a slow one, and sends the notice again.
    void this.settle(sale)
  }

  // Delivers the code, or tells the house why not. Nobody waits for it, so it never throws.
  async settle(key: SaleKey): Promise<void> {
    const order = `${key.platform} ${key.orderId}`
    try {
      const { codeNotSent, houseNotTold } = await this.settleSale.execute({ key, webOrigin: getWebOrigin() })
      if (codeNotSent) this.logger.error(`${order}: the e-mail with the code did not leave (${mailFailure(codeNotSent)}).`)
      if (houseNotTold) this.logger.error(`${order}: the house was not told (${mailFailure(houseNotTold)}).`)
    } catch (error) {
      this.logger.error(`${order}: not settled (${mailFailure(error)}).`)
    }
  }

  // One at a time: the mail server may be the one in trouble.
  private async settleAll(keys: readonly SaleKey[]): Promise<void> {
    for (const key of keys) await this.settle(key)
  }

  async settlePending(): Promise<void> {
    await this.settleAll(await this.settleSale.findUnsettled())
  }

  // The admin's button: waits for the e-mail, to say whether it left.
  async sendCode({ email, ...key }: SendCodeDto): Promise<void> {
    try {
      await this.sendCourseCode.execute({ key, webOrigin: getWebOrigin(), email })
    } catch (error) {
      const http = toHttp(error)
      if (http !== error) throw http
      this.logger.error(`${key.platform} ${key.orderId}: the e-mail with the code did not leave (${mailFailure(error)}).`)
      throw new ConflictException({ code: 'MAIL_NOT_SENT', message: 'The e-mail did not leave.' })
    }
  }

  async linkProduct(link: LinkProductDto): Promise<{ delivered: number }> {
    try {
      const waiting = await this.linkSoldProduct.execute(link)
      void this.settleAll(waiting)
      return { delivered: waiting.length }
    } catch (error) {
      throw toHttp(error)
    }
  }

  async unlinkProduct({ platform, productId }: Pick<SaleKey, 'platform' | 'productId'>): Promise<void> {
    await this.prisma.courseProduct.deleteMany({ where: { platform, productId } })
  }

  async list(): Promise<SalesDto> {
    const month = metricsDay(new Date()).slice(0, 7)
    const { from, to } = monthRange(month)
    const [waiting, tally, products, sales] = await Promise.all([
      this.prisma.courseSale.count({ where: { status: 'APPROVED', course: null } }),
      tallySales(this.prisma, { createdAt: { gte: from, lt: to } }),
      this.prisma.courseProduct.findMany({ orderBy: { createdAt: 'asc' }, select: { platform: true, productId: true, course: true } }),
      this.prisma.courseSale.findMany({
        orderBy: { createdAt: 'desc' },
        take: LISTED_SALES,
        select: {
          platform: true, orderId: true, productId: true, status: true, course: true, email: true, emailedAt: true, createdAt: true,
          code: { select: { code: true, usedCount: true } },
        },
      }),
    ])
    const api = getPublicApiUrl()
    return {
      waiting,
      month: { month, ...tally },
      platforms: [
        { platform: 'HOTMART', ready: getHotmartWebhookToken() !== null, noticeUrl: api && `${api}/sale-notices/hotmart` },
        { platform: 'KIWIFY', ready: getKiwifyWebhookToken() !== null, noticeUrl: api && `${api}/sale-notices/kiwify` },
      ],
      // The house sells by course: only the other platforms have products to link.
      products: products.flatMap(({ platform, ...product }) => (platform === 'STRIPE' ? [] : [{ platform, ...product }])),
      sales: sales.map(({ code, ...sale }) => ({ ...sale, code: code?.code ?? null, redeemed: (code?.usedCount ?? 0) > 0 })),
    }
  }
}
