import type { IStudyReminderRepository } from '../repositories/IStudyReminderRepository'
import type { IUnsubscribeTokens } from '../services/IUnsubscribeTokens'

export class InvalidUnsubscribeTokenError extends Error {
  constructor() {
    super('Invalid unsubscribe link.')
    this.name = 'InvalidUnsubscribeTokenError'
  }
}

// The link in the e-mail (signed token, no login) can only turn the reminders off: a token
// forwarded or leaked must not be able to sign anyone back up. Turning them back on is done
// from the profile, logged in.
export class ChangeStudyReminders {
  constructor(
    private readonly reminders: IStudyReminderRepository,
    private readonly tokens: IUnsubscribeTokens,
  ) {}

  async unsubscribeByToken(token: string): Promise<void> {
    const userId = this.tokens.verify(token)
    if (!userId || !(await this.reminders.setEnabled(userId, false))) throw new InvalidUnsubscribeTokenError()
  }

  async forUser(userId: string, enabled: boolean): Promise<void> {
    await this.reminders.setEnabled(userId, enabled)
  }
}
