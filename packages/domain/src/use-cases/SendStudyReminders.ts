import { isGuestEmail } from '../entities/GuestAccount'
import {
  LAST_REMINDER_DAY,
  absenceDay,
  brasiliaDay,
  isReminderDay,
  oneClickUnsubscribeLink,
  reviewsLink,
  studyReminderEmail,
  unsubscribeLink,
} from '../entities/StudyReminder'
import type { IStudyReminderRepository } from '../repositories/IStudyReminderRepository'
import type { IMailer } from '../services/IMailer'
import type { IUnsubscribeTokens } from '../services/IUnsubscribeTokens'

export interface SendStudyRemindersInput {
  // The web's address; every link in the e-mail points there.
  appUrl: string
}

export interface SendStudyRemindersResult {
  sent: number
  failed: number
}

// The daily evening run. Safe to run twice or on two instances at once: each e-mail is sent
// only after its (user, day) row is claimed, and the claim is unique.
export class SendStudyReminders {
  constructor(
    private readonly reminders: IStudyReminderRepository,
    private readonly mailer: IMailer,
    private readonly tokens: IUnsubscribeTokens,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute({ appUrl }: SendStudyRemindersInput): Promise<SendStudyRemindersResult> {
    const now = this.now()
    const today = brasiliaDay(now)
    const result: SendStudyRemindersResult = { sent: 0, failed: 0 }

    for (const candidate of await this.reminders.findCandidates(now)) {
      if (isGuestEmail(candidate.email)) continue
      const day = absenceDay({ now, lastStudyDate: candidate.lastStudyDate, oldestDue: candidate.oldestDue })
      if (day === null || !isReminderDay(day)) continue
      if (!(await this.reminders.claim(candidate.userId, today))) continue

      const token = this.tokens.sign(candidate.userId)
      const mail = studyReminderEmail(candidate.courseLanguage, {
        name: candidate.name,
        dueCount: candidate.dueCount,
        courseName: candidate.courseName,
        reviewsLink: reviewsLink(appUrl),
        unsubscribeLink: unsubscribeLink(appUrl, token),
        final: day === LAST_REMINDER_DAY,
      })
      try {
        await this.mailer.send({
          to: candidate.email,
          ...mail,
          headers: {
            'List-Unsubscribe': `<${oneClickUnsubscribeLink(appUrl, token)}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        })
        result.sent++
      } catch {
        // Frees the day only so a second run on the same evening could try again. There is no
        // catch-up: a day whose e-mail failed is not resent the next day, the cadence just moves on.
        await this.reminders.release(candidate.userId, today)
        result.failed++
      }
    }
    return result
  }
}
