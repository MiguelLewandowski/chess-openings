import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import type { AccessCodeRecord, IAccessCodeRepository, NewAccessCode } from '@chess-openings/domain'

@Injectable()
export class PrismaAccessCodeRepository implements IAccessCodeRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByCode(code: string): Promise<AccessCodeRecord | null> {
    return this.prisma.accessCode.findUnique({
      where: { code },
      select: { id: true, code: true, course: true, maxUses: true, usedCount: true, expiresAt: true },
    })
  }

  async createMany(codes: NewAccessCode[]): Promise<void> {
    await this.prisma.accessCode.createMany({ data: codes })
  }

  // The use is spent by a conditional UPDATE (usedCount < maxUses), so the database, not a
  // read made earlier, decides whether a use is left: two redeems at once can't both win.
  consumeAndGrant(codeId: string, userId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.accessCode.updateMany({
        where: { id: codeId, usedCount: { lt: tx.accessCode.fields.maxUses } },
        data: { usedCount: { increment: 1 } },
      })
      if (count === 0) return false

      const { course } = await tx.accessCode.findUniqueOrThrow({ where: { id: codeId }, select: { course: true } })
      await tx.courseAccess.upsert({
        where: { userId_course: { userId, course } },
        create: { userId, course, source: 'CODE', codeId },
        update: {},
      })
      return true
    })
  }
}
