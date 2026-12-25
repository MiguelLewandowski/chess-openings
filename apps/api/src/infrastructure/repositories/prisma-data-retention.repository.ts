import { Injectable } from '@nestjs/common'
import { GUEST_EMAIL_DOMAIN, metricsDay, type IDataRetentionRepository } from '@chess-openings/domain'
import { PrismaService } from '../prisma.service'
import { deleteStudents } from './delete-students'

// A guest can carry thousands of rows: a few at a time keeps each transaction short.
const GUESTS_AT_A_TIME = 50

@Injectable()
export class PrismaDataRetentionRepository implements IDataRetentionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async deleteGuestsUnseenSince(date: Date): Promise<number> {
    let total = 0
    for (;;) {
      const deleted = await this.deleteSomeGuests(date)
      if (deleted === 0) return total
      total += deleted
    }
  }

  // The e-mail is what marks a guest (the first ones were given a random password). Locked before
  // anything goes: a guest who signs up at this very moment is either skipped here or
  // no longer matches. Without the date (a guest born during the deploy) the creation date counts.
  private deleteSomeGuests(date: Date): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        const guests = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "User"
          WHERE email LIKE ${`%@${GUEST_EMAIL_DOMAIN}`} AND role = 'STUDENT'
            AND COALESCE("guestSeenAt", "createdAt") < ${date}
          ORDER BY id LIMIT ${GUESTS_AT_A_TIME} FOR UPDATE SKIP LOCKED`
        if (guests.length === 0) return 0
        return deleteStudents(tx, guests.map((guest) => guest.id))
      },
      { timeout: 60_000 },
    )
  }

  async deletePasswordLinksBefore(date: Date): Promise<number> {
    return (await this.prisma.passwordResetToken.deleteMany({ where: { createdAt: { lt: date } } })).count
  }

  async deleteReminderRecordsBefore(date: Date): Promise<number> {
    return (await this.prisma.studyReminderSent.deleteMany({ where: { createdAt: { lt: date } } })).count
  }

  async forgetUnlinkedBuyersBefore(date: Date): Promise<number> {
    return (await this.prisma.courseSale.updateMany({ where: { codeId: null, email: { not: null }, createdAt: { lt: date } }, data: { email: null } })).count
  }

  async deleteAssistantQuestionsBefore(day: string): Promise<number> {
    await this.prisma.assistantUsage.deleteMany({ where: { day: { lt: day } } })
    return (await this.prisma.assistantQuestion.deleteMany({ where: { day: { lt: day } } })).count
  }

  async forgetAppErrorsBefore(date: Date): Promise<number> {
    const day = { lt: metricsDay(date) }
    const [{ count }] = await this.prisma.$transaction([
      this.prisma.appError.deleteMany({ where: { lastSeenAt: { lt: date } } }),
      this.prisma.appErrorDay.deleteMany({ where: { day } }),
      this.prisma.appErrorPerson.deleteMany({ where: { day } }),
    ])
    return count
  }

  async deleteVisitorSaltsBefore(day: string): Promise<number> {
    return (await this.prisma.visitorSalt.deleteMany({ where: { day: { lt: day } } })).count
  }
}
