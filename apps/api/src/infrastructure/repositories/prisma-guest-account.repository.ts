import { Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import {
  EmailTakenError,
  type AccountIdentity,
  type AccountSnapshot,
  type GuestConversion,
  type GuestMergePlan,
  type IGuestAccountRepository,
} from '@chess-openings/domain'

@Injectable()
export class PrismaGuestAccountRepository implements IGuestAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAccount(userId: string): Promise<AccountIdentity | null> {
    return this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } })
  }

  async isEmailTaken(email: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { email } })) > 0
  }

  async convertGuest(userId: string, { email, passwordHash, name }: GuestConversion): Promise<void> {
    try {
      await this.prisma.user.update({ where: { id: userId }, data: { email, password: passwordHash, name } })
    } catch (error) {
      // Someone signed up with the same e-mail between the check and this write.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new EmailTakenError()
      throw error
    }
  }

  async loadSnapshot(userId: string): Promise<AccountSnapshot | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        xp: true,
        streak: true,
        lastStudyDate: true,
        styleArchetype: true,
        progress: { select: { exerciseId: true, updatedAt: true } },
        practiceSubmissions: { select: { attemptId: true } },
        openingChoices: { select: { family: true } },
        courseAccesses: { select: { course: true } },
      },
    })
    if (!user) return null
    return {
      userId: user.id,
      xp: user.xp,
      streak: user.streak,
      lastStudyDate: user.lastStudyDate,
      styleArchetype: user.styleArchetype,
      progress: user.progress,
      submissionAttemptIds: user.practiceSubmissions.map((s) => s.attemptId),
      choiceFamilies: user.openingChoices.map((c) => c.family),
      courses: user.courseAccesses.map((a) => a.course),
    }
  }

  async applyMerge(plan: GuestMergePlan): Promise<void> {
    const { guestId, accountId } = plan
    await this.prisma.$transaction(async (tx) => {
      // The account's row for an exercise the guest studied later gives way to the guest's.
      await tx.userProgress.deleteMany({ where: { userId: accountId, exerciseId: { in: plan.progressFromGuest } } })
      await tx.userProgress.updateMany({
        where: { userId: guestId, exerciseId: { in: plan.progressFromGuest } },
        data: { userId: accountId },
      })
      await tx.practiceSubmission.updateMany({
        where: { userId: guestId, attemptId: { in: plan.submissionsFromGuest } },
        data: { userId: accountId },
      })
      await tx.userOpeningChoice.updateMany({
        where: { userId: guestId, family: { in: plan.choicesFromGuest } },
        data: { userId: accountId },
      })
      await tx.courseAccess.updateMany({
        where: { userId: guestId, course: { in: plan.coursesFromGuest } },
        data: { userId: accountId },
      })
      await tx.courseRequest.updateMany({ where: { userId: guestId }, data: { userId: accountId } })
      // The coordinate rounds tick the trail's "reading the squares": the account keeps them.
      // Their ids come from the browser (random UUIDs), so they never clash with the account's.
      await tx.coordinateRound.updateMany({ where: { userId: guestId }, data: { userId: accountId } })
      // The guest's lesson starts are the account's now (their dedupe key keeps the guest's id: harmless).
      await tx.productEvent.updateMany({ where: { userId: guestId, type: 'LESSON_START' }, data: { userId: accountId } })
      await tx.user.update({ where: { id: accountId }, data: plan.user })
      // Whatever was not moved (older SM-2 rows, duplicates) goes with the guest.
      await tx.user.delete({ where: { id: guestId } })
    })
  }
}
