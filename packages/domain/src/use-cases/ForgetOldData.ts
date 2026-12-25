import { APP_ERROR_KEPT_DAYS, ASSISTANT_QUESTION_KEPT_DAYS, GUEST_IDLE_DAYS, PASSWORD_LINK_KEPT_DAYS, REMINDER_RECORD_KEPT_DAYS, SALE_EMAIL_WAIT_DAYS } from '../entities/DataRetention'
import { metricsDay } from '../metrics/ProductEvent'
import type { IDataRetentionRepository } from '../repositories/IDataRetentionRepository'

export interface ForgottenData {
  visitorSalts: number
  passwordLinks: number
  reminderRecords: number
  buyerEmails: number
  assistantQuestions: number
  appErrors: number
  guests: number
}

const DAY_MS = 24 * 60 * 60 * 1000

// The daily cleanup the privacy page promises. The guests come last: it is the longest step, and
// a failure there leaves the others done.
export class ForgetOldData {
  constructor(
    private readonly data: IDataRetentionRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(): Promise<ForgottenData> {
    const now = this.now()
    const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS)
    return {
      visitorSalts: await this.data.deleteVisitorSaltsBefore(metricsDay(now)),
      passwordLinks: await this.data.deletePasswordLinksBefore(daysAgo(PASSWORD_LINK_KEPT_DAYS)),
      reminderRecords: await this.data.deleteReminderRecordsBefore(daysAgo(REMINDER_RECORD_KEPT_DAYS)),
      buyerEmails: await this.data.forgetUnlinkedBuyersBefore(daysAgo(SALE_EMAIL_WAIT_DAYS)),
      assistantQuestions: await this.data.deleteAssistantQuestionsBefore(metricsDay(daysAgo(ASSISTANT_QUESTION_KEPT_DAYS))),
      appErrors: await this.data.forgetAppErrorsBefore(daysAgo(APP_ERROR_KEPT_DAYS)),
      guests: await this.data.deleteGuestsUnseenSince(daysAgo(GUEST_IDLE_DAYS)),
    }
  }
}
