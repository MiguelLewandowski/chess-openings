import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { REMINDER_TIME_ZONE } from '@chess-openings/domain'
import { isStudyReminderSchedulerEnabled } from '../../common/env'
import { RemindersService } from './reminders.service'

// 19:00 in Brasília, every day, and again at 20:00 for whoever the first run missed: an e-mail that
// failed, or a deploy at the very hour. Runs only when STUDY_REMINDERS_ENABLED=true: the timers also
// exist when only the data cleanup is on (see AppModule), so it checks for itself. Several instances may fire at
// once: the (user, day) unique row claimed before each e-mail keeps it to one per student.
@Injectable()
export class RemindersScheduler {
  private readonly logger = new Logger('StudyReminders')

  constructor(private readonly reminders: RemindersService) {}

  @Cron('0 19,20 * * *', { name: 'study-reminders', timeZone: REMINDER_TIME_ZONE })
  async run(): Promise<void> {
    if (!isStudyReminderSchedulerEnabled()) return
    try {
      await this.reminders.sendDue()
    } catch (error) {
      this.logger.error(`Study reminder run failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}
