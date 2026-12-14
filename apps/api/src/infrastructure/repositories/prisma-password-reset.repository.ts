import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import type { IPasswordResetRepository, PasswordResetUser, ResetTokenRecord } from '@chess-openings/domain'

@Injectable()
export class PrismaPasswordResetRepository implements IPasswordResetRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserByEmail(email: string): Promise<PasswordResetUser | null> {
    return this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, email: true, name: true },
    })
  }

  countTokensSince(userId: string, since: Date): Promise<number> {
    return this.prisma.passwordResetToken.count({ where: { userId, createdAt: { gte: since } } })
  }

  async createToken(token: { userId: string; tokenHash: string; expiresAt: Date }): Promise<void> {
    await this.prisma.passwordResetToken.create({ data: token })
  }

  findToken(tokenHash: string): Promise<ResetTokenRecord | null> {
    return this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    })
  }

  resetPassword({ tokenId, userId, passwordHash }: { tokenId: string; userId: string; passwordHash: string }): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const now = new Date()
      // The conditional update is the lock: of two tabs submitting the same link, one wins.
      const spent = await tx.passwordResetToken.updateMany({ where: { id: tokenId, usedAt: null }, data: { usedAt: now } })
      if (spent.count === 0) return false
      await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } })
      await tx.user.update({
        where: { id: userId },
        data: { password: passwordHash, sessionVersion: { increment: 1 } },
      })
      return true
    })
  }
}
