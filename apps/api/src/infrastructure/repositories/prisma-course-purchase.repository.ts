import { Injectable } from '@nestjs/common'
import { awaitsCourse, tallyOf, type CoursePayment, type CoursePurchase, type ICoursePurchaseRepository, type PresaleTally, type SeenBefore } from '@chess-openings/domain'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'

const COLUMNS = {
  paymentId: true, course: true, userId: true, email: true, language: true, amount: true, currency: true, country: true, presale: true, deliveredAt: true, paidAt: true,
  disputed: true, returnReason: true, returnState: true, returnProblem: true,
} as const

const AT_ONCE = 50

// Whoever returned the money by hand talks to the buyer.
const TO_TELL = {
  returnState: 'DONE',
  returnReason: { in: ['COUNTRY', 'REPEATED', 'PRESALE'] },
  returnToldAt: null,
  email: { not: null },
} satisfies Prisma.CoursePurchaseWhereInput

// The purchases of a presale that stay with the buyer. A disputed one is with the bank of the card.
export const KEPT_PRESALE = { presale: true, disputed: false, returnReason: null } satisfies Prisma.CoursePurchaseWhereInput

const findWaiting = async (db: Prisma.TransactionClient, course: string) =>
  (await db.coursePurchase.findMany({ where: { ...KEPT_PRESALE, course }, select: COLUMNS })).filter(awaitsCourse)

const toAsk = (staleBefore: Date) =>
  ({ returnState: 'ASKED', OR: [{ returnTriedAt: null }, { returnTriedAt: { lt: staleBefore } }] }) satisfies Prisma.CoursePurchaseWhereInput

// Purchases of a course and the end of its presale, called off or delivered, take turns.
export const lockPurchasesOf = (tx: Prisma.TransactionClient, course: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`purchases/${course}`}, 0))`

// Only what a reading can change: writing the whole row back would bring to life an address forgotten
// meanwhile (the account was deleted, the return was told).
const changesOf = ({ email, disputed, returnReason, returnState, returnProblem }: CoursePurchase) => ({
  disputed, returnReason, returnState, returnProblem, ...(email === null && { email }),
})

@Injectable()
export class PrismaCoursePurchaseRepository implements ICoursePurchaseRepository {
  constructor(private readonly prisma: PrismaService) {}

  record(payment: CoursePayment, decide: (current: CoursePurchase | null, seen: SeenBefore) => CoursePurchase): Promise<CoursePurchase> {
    const { id: paymentId, course } = payment
    return this.prisma.$transaction(async (tx) => {
      await lockPurchasesOf(tx, course)
      const current = await tx.coursePurchase.findUnique({ where: { paymentId }, select: COLUMNS })
      const price = await tx.coursePrice.findUnique({ where: { course }, select: { calledOffAt: true, arrivesOn: true } })
      // The price goes away only when no buyer of a presale waits any more: a payment that arrives after
      // that (the page to pay stays open for half an hour) has nobody left to make its course.
      const presaleCalledOff = !price || price.calledOffAt !== null
      const seen: SeenBefore = { bought: !current && (await this.keepsAnother(tx, payment)), presaleCalledOff, courseReady: !presaleCalledOff && !price.arrivesOn }
      const next = decide(current, seen)
      if (!current) await tx.coursePurchase.create({ data: next })
      else await tx.coursePurchase.update({ where: { paymentId }, data: changesOf(next) })
      return next
    })
  }

  private async keepsAnother(tx: Prisma.TransactionClient, { id, course, userId, email }: CoursePayment): Promise<boolean> {
    const buyers: Prisma.CoursePurchaseWhereInput[] = [
      ...(userId ? [{ userId }] : []),
      // Two accounts may pay with one address: the address only tells when an account does not.
      ...(email ? [{ email, ...(userId && { userId: null }) }] : []),
    ]
    if (buyers.length === 0) return false
    return (await tx.coursePurchase.count({ where: { course, paymentId: { not: id }, disputed: false, returnReason: null, OR: buyers } })) > 0
  }

  // One conditional UPDATE: of two at the same time, the second waits for the row and no longer matches.
  async claimReturn(paymentId: string, now: Date, staleBefore: Date): Promise<number | null> {
    const { count } = await this.prisma.coursePurchase.updateMany({
      where: { paymentId, ...toAsk(staleBefore) },
      data: { returnTriedAt: now, returnAttempts: { increment: 1 } },
    })
    if (count === 0) return null
    return (await this.prisma.coursePurchase.findUniqueOrThrow({ where: { paymentId }, select: { returnAttempts: true } })).returnAttempts
  }

  async setReturnProblem(paymentId: string, returnProblem: string): Promise<void> {
    await this.prisma.coursePurchase.updateMany({ where: { paymentId, returnState: 'ASKED' }, data: { returnProblem } })
  }

  async findReturnsToAsk(staleBefore: Date): Promise<string[]> {
    const rows = await this.prisma.coursePurchase.findMany({ where: toAsk(staleBefore), orderBy: { paidAt: 'asc' }, take: AT_ONCE, select: { paymentId: true } })
    return rows.map(({ paymentId }) => paymentId)
  }

  async claimReturnMail(paymentId: string, now: Date): Promise<CoursePurchase | null> {
    const { count } = await this.prisma.coursePurchase.updateMany({ where: { paymentId, ...TO_TELL }, data: { returnToldAt: now } })
    return count === 0 ? null : this.prisma.coursePurchase.findUnique({ where: { paymentId }, select: COLUMNS })
  }

  async releaseReturnMail(paymentId: string): Promise<void> {
    await this.prisma.coursePurchase.updateMany({ where: { paymentId }, data: { returnToldAt: null } })
  }

  async forgetEmail(paymentId: string): Promise<void> {
    await this.prisma.coursePurchase.updateMany({ where: { paymentId }, data: { email: null } })
  }

  async findReturnsToTell(): Promise<string[]> {
    const rows = await this.prisma.coursePurchase.findMany({ where: TO_TELL, orderBy: { paidAt: 'asc' }, take: AT_ONCE, select: { paymentId: true } })
    return rows.map(({ paymentId }) => paymentId)
  }

  async tallyPresale(course: string): Promise<PresaleTally> {
    return tallyOf(await findWaiting(this.prisma, course))
  }

  countPresaleBeingReturned(course: string): Promise<number> {
    return this.prisma.coursePurchase.count({ where: { course, returnReason: 'PRESALE', returnState: { in: ['ASKED', 'PENDING', 'FAILED'] } } })
  }

  callOffPresale(course: string, agreed: PresaleTally, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await lockPurchasesOf(tx, course)
      const waiting = await findWaiting(tx, course)
      const { count, total } = tallyOf(waiting)
      if (count !== agreed.count || total !== agreed.total) return false
      await tx.coursePrice.update({ where: { course }, data: { calledOffAt: now } })
      await tx.coursePurchase.updateMany({ where: { paymentId: { in: waiting.map(({ paymentId }) => paymentId) } }, data: { returnReason: 'PRESALE', returnState: 'ASKED' } })
      return true
    })
  }

  // One asked for a moment ago and still without an answer keeps its turn.
  async retryStuckReturns(): Promise<number> {
    const { count } = await this.prisma.coursePurchase.updateMany({
      where: { OR: [{ returnState: 'FAILED' }, { returnState: 'ASKED', returnProblem: { not: null } }] },
      data: { returnState: 'ASKED', returnTriedAt: null },
    })
    return count
  }
}
