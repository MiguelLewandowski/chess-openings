import { normalizeEmail } from '../entities/Email'
import { isGuestEmail } from '../entities/GuestAccount'
import type { Language } from '../entities/Language'
import {
  MAX_RESET_EMAILS_PER_HOUR,
  PASSWORD_RESET_TTL_MS,
  passwordResetEmail,
  resetPasswordLink,
} from '../entities/PasswordReset'
import type { IPasswordResetRepository } from '../repositories/IPasswordResetRepository'
import type { IMailer } from '../services/IMailer'
import type { ISecretTokens } from '../services/ISecretTokens'

export interface RequestPasswordResetInput {
  email: string
  language: Language
  // The web's address; the link in the e-mail points there.
  resetUrlBase: string
}

// Never tells the caller whether the e-mail has an account: it resolves the same way for an
// unknown address, a guest, an account over the hourly limit and a mailed link.
export class RequestPasswordReset {
  constructor(
    private readonly resets: IPasswordResetRepository,
    private readonly secrets: ISecretTokens,
    private readonly mailer: IMailer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({ email, language, resetUrlBase }: RequestPasswordResetInput): Promise<void> {
    const user = await this.resets.findUserByEmail(normalizeEmail(email))
    if (!user || isGuestEmail(user.email)) return

    const now = this.now()
    const recent = await this.resets.countTokensSince(user.id, new Date(now.getTime() - 60 * 60 * 1000))
    if (recent >= MAX_RESET_EMAILS_PER_HOUR) return

    const token = this.secrets.generate()
    await this.resets.createToken({
      userId: user.id,
      tokenHash: this.secrets.hash(token),
      expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
    })

    const mail = passwordResetEmail(language, { name: user.name, link: resetPasswordLink(resetUrlBase, token) })
    await this.mailer.send({ to: user.email, ...mail })
  }
}
