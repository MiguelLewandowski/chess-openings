import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import type { AccessCodeRecord, IAccessCodeRepository, NewAccessCode } from '@chess-openings/domain'

class NoUseLeft extends Error {}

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

  // The access goes first: a second click by the same student waits on its unique row and finds it
  // done, so it spends nothing. The use is spent by a conditional UPDATE (usedCount < maxUses), so
  // the database, not a read made earlier, decides whether one is left: two students can't both
  // win the last. With none left the access just created is rolled back.
  async consumeAndGrant(codeId: string, userId: string): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const { course } = await tx.accessCode.findUniqueOrThrow({ where: { id: codeId }, select: { course: true } })
        // The preview of the draft would end when the course is published: the code takes its place.
        await tx.courseAccess.deleteMany({ where: { userId, course, source: 'PREVIEW' } })
        const granted = await tx.courseAccess.createMany({ data: [{ userId, course, source: 'CODE', codeId }], skipDuplicates: true })
        if (granted.count === 0) return

        const spent = await tx.accessCode.updateMany({
          where: { id: codeId, usedCount: { lt: tx.accessCode.fields.maxUses } },
          data: { usedCount: { increment: 1 } },
        })
        if (spent.count === 0) throw new NoUseLeft()
      })
      return true
    } catch (error) {
      if (error instanceof NoUseLeft) return false
      throw error
    }
  }
}
