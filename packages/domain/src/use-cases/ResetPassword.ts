import { MIN_PASSWORD_LENGTH } from '../entities/PasswordReset'
import type { IPasswordResetRepository } from '../repositories/IPasswordResetRepository'
import type { IPasswordHasher } from '../services/IPasswordHasher'
import type { ISecretTokens } from '../services/ISecretTokens'

// One message for unknown, expired and spent links: the page offers a new link in all three.
export class InvalidResetTokenError extends Error {
  constructor() {
    super('This reset link is invalid or has expired.')
  }
}

export class PasswordTooShortError extends Error {
  constructor() {
    super(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`)
  }
}

export class ResetPassword {
  constructor(
    private readonly resets: IPasswordResetRepository,
    private readonly secrets: ISecretTokens,
    private readonly hasher: IPasswordHasher,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({ token, newPassword }: { token: string; newPassword: string }): Promise<void> {
    if (newPassword.length < MIN_PASSWORD_LENGTH) throw new PasswordTooShortError()

    const found = token ? await this.resets.findToken(this.secrets.hash(token)) : null
    if (!found || found.usedAt || found.expiresAt.getTime() <= this.now().getTime()) {
      throw new InvalidResetTokenError()
    }

    const passwordHash = await this.hasher.hash(newPassword)
    const done = await this.resets.resetPassword({ tokenId: found.id, userId: found.userId, passwordHash })
    if (!done) throw new InvalidResetTokenError()
  }
}
