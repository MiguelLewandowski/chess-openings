import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { REMINDER_TIME_ZONE } from '@chess-openings/domain'
import { isDataCleanupEnabled } from '../../common/env'
import { RetentionService } from './retention.service'

// Every day at 4:17 in Brasília, when almost nobody studies. Its own switch, apart from the study
// reminder's: DATA_CLEANUP_ENABLED=true. A run missed by a deploy is caught up the next day.
@Injectable()
export class RetentionScheduler {
  private readonly logger = new Logger('DataCleanup')

  constructor(private readonly retention: RetentionService) {}

  @Cron('17 4 * * *', { name: 'data-cleanup', timeZone: REMINDER_TIME_ZONE })
  async run(): Promise<void> {
    if (!isDataCleanupEnabled()) return
    try {
      const { guests, passwordLinks, reminderRecords, buyerEmails, appErrors, assistantQuestions, visitorSalts } = await this.retention.forget()
      this.logger.log(`Deleted ${guests} idle guests, ${passwordLinks} password links, ${reminderRecords} reminder records, ${buyerEmails} e-mails of unlinked purchases, ${appErrors} old errors, ${assistantQuestions} questions to the assistant, ${visitorSalts} visitor salts`)
    } catch (error) {
      this.logger.error(`Data cleanup failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}
