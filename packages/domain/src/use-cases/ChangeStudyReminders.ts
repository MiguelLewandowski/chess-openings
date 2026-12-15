import type { IStudyReminderRepository } from '../repositories/IStudyReminderRepository'
import type { IUnsubscribeTokens } from '../services/IUnsubscribeTokens'

export class InvalidUnsubscribeTokenError extends Error {
  constructor() {
    super('Invalid unsubscribe link.')
    this.name = 'InvalidUnsubscribeTokenError'
  }
}

// Turns the study reminders on or off: from the link in the e-mail (signed token, no login)
// or from the profile (logged in).
export class ChangeStudyReminders {
  constructor(
    private readonly reminders: IStudyReminderRepository,
    private readonly tokens: IUnsubscribeTokens,
  ) {}

  async byToken(token: string, enabled: boolean): Promise<void> {
    const userId = this.tokens.verify(token)
    if (!userId || !(await this.reminders.setEnabled(userId, enabled))) throw new InvalidUnsubscribeTokenError()
  }

  async forUser(userId: string, enabled: boolean): Promise<void> {
    await this.reminders.setEnabled(userId, enabled)
  }
}
