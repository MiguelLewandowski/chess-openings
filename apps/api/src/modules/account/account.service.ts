import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common'
import { AccountNotDeletableError, DeleteOwnAccount, WrongPasswordError } from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaAccountRepository } from '../../infrastructure/repositories/prisma-account.repository'
import { BcryptPasswordHasher } from '../../infrastructure/services/bcrypt-password-hasher'
import { ACCOUNT_DATA, purchasesOf } from './account-data.query'

@Injectable()
export class AccountService {
  private readonly deleteOwnAccount: DeleteOwnAccount

  constructor(
    private readonly prisma: PrismaService,
    accounts: PrismaAccountRepository,
    passwords: BcryptPasswordHasher,
  ) {
    this.deleteOwnAccount = new DeleteOwnAccount(accounts, passwords)
  }

  // Read side (CQRS-lite).
  async data(userId: string) {
    const account = await this.prisma.user.findUnique({ where: { id: userId }, select: ACCOUNT_DATA })
    if (!account) throw new UnauthorizedException('User not found.')
    const purchases = await this.prisma.courseSale.findMany({
      where: purchasesOf(userId, account.email),
      select: { platform: true, orderId: true, status: true, course: true, email: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    })
    return { exportedAt: new Date().toISOString(), ...account, purchases }
  }

  async delete(userId: string, password: string | null): Promise<void> {
    try {
      await this.deleteOwnAccount.execute({ userId, password })
    } catch (error) {
      if (error instanceof WrongPasswordError) throw new ForbiddenException({ code: 'WRONG_PASSWORD', message: error.message })
      if (error instanceof AccountNotDeletableError) throw new ConflictException({ code: 'ACCOUNT_NOT_DELETABLE', message: error.message })
      throw error
    }
  }
}
