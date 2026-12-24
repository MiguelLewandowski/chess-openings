import { isGuestEmail } from '../entities/GuestAccount'
import type { IAccountRepository } from '../repositories/IAccountRepository'
import type { IPasswordVerifier } from '../services/IPasswordHasher'

export class WrongPasswordError extends Error {
  constructor() {
    super('Wrong password.')
  }
}

// An administrator or teacher account carries other people's courses and classes.
export class AccountNotDeletableError extends Error {
  constructor() {
    super('This account cannot be deleted here.')
  }
}

// The student deletes the account and all the study in it. Whoever has a password gives it again,
// so an open browser is not enough. A guest is never asked: the first ones were born with a random
// password they never saw.
export class DeleteOwnAccount {
  constructor(
    private readonly accounts: IAccountRepository,
    private readonly passwords: IPasswordVerifier,
  ) {}

  async execute({ userId, password }: { userId: string; password: string | null }): Promise<void> {
    const account = await this.accounts.find(userId)
    if (!account) return
    if (account.role !== 'STUDENT') throw new AccountNotDeletableError()
    if (!isGuestEmail(account.email) && !(await this.isRight(password, account.passwordHash))) throw new WrongPasswordError()
    if (!(await this.accounts.delete(userId))) throw new AccountNotDeletableError()
  }

  private async isRight(password: string | null, passwordHash: string | null): Promise<boolean> {
    if (!password || !passwordHash) return false
    return this.passwords.matches(password, passwordHash)
  }
}
