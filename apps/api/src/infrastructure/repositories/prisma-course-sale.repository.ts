import { Injectable } from '@nestjs/common'
import { familyNameOf, type CourseSale, type ICourseSaleRepository, type Language, type SaleAlertReason, type SaleKey, type SalesPlatform } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'
import { courseWhere } from './prisma-course-access.repository'

const COLUMNS = {
  platform: true, orderId: true, productId: true, status: true, course: true, email: true, emailedAt: true, codeId: true,
  code: { select: { code: true } },
} as const

const UNSETTLED_AT_ONCE = 50

const idOf = ({ platform, orderId, productId }: SaleKey): SaleKey => ({ platform, orderId, productId })
const keyOf = ({ platform, orderId, productId }: SaleKey) => ({ platform_orderId_productId: { platform, orderId, productId } })

@Injectable()
export class PrismaCourseSaleRepository implements ICourseSaleRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findCourseOf(platform: SalesPlatform, productId: string): Promise<string | null> {
    const product = await this.prisma.courseProduct.findUnique({ where: { platform_productId: { platform, productId } }, select: { course: true } })
    return product?.course ?? null
  }

  async linkProduct(platform: SalesPlatform, productId: string, course: string): Promise<void> {
    await this.prisma.courseProduct.upsert({
      where: { platform_productId: { platform, productId } },
      create: { platform, productId, course },
      update: { course },
    })
  }

  async find(key: SaleKey): Promise<CourseSale | null> {
    const row = await this.prisma.courseSale.findUnique({ where: keyOf(key), select: COLUMNS })
    return row && { ...row, code: row.code?.code ?? null }
  }

  async isOpened(key: SaleKey): Promise<boolean> {
    return (await this.prisma.courseSale.count({ where: { ...idOf(key), code: { accesses: { some: {} } } } })) > 0
  }

  findWithoutCode(platform: SalesPlatform, productId: string): Promise<SaleKey[]> {
    return this.prisma.courseSale.findMany({
      where: { platform, productId, status: 'APPROVED', codeId: null },
      select: { platform: true, orderId: true, productId: true },
    })
  }

  async change(key: SaleKey, decide: (current: CourseSale | null) => CourseSale): Promise<CourseSale> {
    const { platform, orderId, productId } = key
    return this.prisma.$transaction(async (tx) => {
      // The first notice has no row to lock yet, so the lock is on the order's number.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${[platform, orderId, productId].join('/')}, 0))`
      const row = await tx.courseSale.findUnique({ where: keyOf(key), select: COLUMNS })
      const next = decide(row && { ...row, code: row.code?.code ?? null })

      let codeId = row?.codeId ?? null
      if (next.code && !codeId && next.course) {
        const created = await tx.accessCode.create({ data: { code: next.code, course: next.course, maxUses: 1, note: `${platform} ${orderId}` } })
        codeId = created.id
      }
      if (next.status === 'REVERSED' && codeId) {
        // The code first: a redeem under way waits for this row, finds no use left and undoes itself.
        await tx.accessCode.update({ where: { id: codeId }, data: { maxUses: 0, expiresAt: new Date() } })
        await tx.courseAccess.deleteMany({ where: { codeId } })
      }
      const reinstated = row?.status === 'REVERSED' && next.status === 'APPROVED'
      if (reinstated && row.codeId) {
        // The access it gave is gone, so the use it spent comes back.
        await tx.accessCode.update({ where: { id: row.codeId }, data: { maxUses: 1, usedCount: 0, expiresAt: null } })
      }
      const data = { status: next.status, course: next.course, email: next.email, codeId, ...(reinstated && { emailedAt: null, sendingAt: null, alerted: [] }) }
      await tx.courseSale.upsert({ where: keyOf(key), create: { platform, orderId, productId, ...data }, update: data })
      return next
    })
  }

  // Each claim is one conditional UPDATE: of two at the same time, the second waits for the row and
  // then no longer matches.
  async claimDelivery(key: SaleKey, now: Date, staleBefore: Date): Promise<boolean> {
    const { count } = await this.prisma.courseSale.updateMany({
      where: { ...idOf(key), status: 'APPROVED', emailedAt: null, OR: [{ sendingAt: null }, { sendingAt: { lt: staleBefore } }] },
      data: { sendingAt: now },
    })
    return count === 1
  }

  async releaseDelivery(key: SaleKey): Promise<void> {
    await this.prisma.courseSale.updateMany({ where: idOf(key), data: { sendingAt: null } })
  }

  async claimAlert(key: SaleKey, reason: SaleAlertReason): Promise<boolean> {
    const { count } = await this.prisma.courseSale.updateMany({ where: { ...idOf(key), NOT: { alerted: { has: reason } } }, data: { alerted: { push: reason } } })
    return count === 1
  }

  async releaseAlert({ platform, orderId, productId }: SaleKey, reason: SaleAlertReason): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "CourseSale" SET alerted = array_remove(alerted, ${reason}::"SaleAlert"), "updatedAt" = NOW() AT TIME ZONE 'UTC'
      WHERE platform = ${platform}::"SalesPlatform" AND "orderId" = ${orderId} AND "productId" = ${productId}`
  }

  findUnsettled(before: Date): Promise<SaleKey[]> {
    const untold = (reason: SaleAlertReason) => ({ NOT: { alerted: { has: reason } } })
    return this.prisma.courseSale.findMany({
      where: {
        status: 'APPROVED',
        emailedAt: null,
        updatedAt: { lt: before },
        OR: [
          { codeId: null, ...untold('UNLINKED') },
          // A used code got to the buyer some other way.
          { code: { usedCount: 0 }, email: null, ...untold('NO_EMAIL') },
          { code: { usedCount: 0 }, email: { not: null }, ...untold('MAIL_NOT_SENT') },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: UNSETTLED_AT_ONCE,
      select: { platform: true, orderId: true, productId: true },
    })
  }

  async setDelivery(key: SaleKey, email: string, emailedAt: Date): Promise<void> {
    // Not a sale reversed while the e-mail was on its way: its address was just forgotten.
    await this.prisma.courseSale.updateMany({
      where: { ...idOf(key), status: 'APPROVED' },
      data: { email, emailedAt, sendingAt: null },
    })
  }

  async boughtHere({ platform, orderId }: SaleKey): Promise<{ language: Language; delivered: boolean } | null> {
    if (platform !== 'STRIPE') return null
    const purchase = await this.prisma.coursePurchase.findUnique({ where: { paymentId: orderId }, select: { language: true, deliveredAt: true } })
    return purchase && { language: purchase.language, delivered: purchase.deliveredAt !== null }
  }

  async courseTitle(course: string): Promise<{ name: string; language: Language; arrivesOn: string | null } | null> {
    const [opening, price] = await Promise.all([
      this.prisma.opening.findFirst({ where: courseWhere(course), select: { name: true, family: true, language: true } }),
      this.prisma.coursePrice.findUnique({ where: { course }, select: { arrivesOn: true } }),
    ])
    return opening && { name: opening.family ? familyNameOf(opening.name) : opening.name, language: opening.language, arrivesOn: price?.arrivesOn ?? null }
  }
}
