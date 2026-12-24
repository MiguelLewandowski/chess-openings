import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'
import {
  ChangeStudyReminders,
  InvalidUnsubscribeTokenError,
  SendStudyReminders,
  isGuestEmail,
  type IMailer,
  type SendStudyRemindersResult,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaStudyReminderRepository } from '../../infrastructure/repositories/prisma-study-reminder.repository'
import { UnsubscribeTokensService } from '../../infrastructure/services/unsubscribe-tokens.service'
import { MAILER } from '../../infrastructure/services/mailer'
import { getWebOrigin, isStudyReminderSchedulerEnabled } from '../../common/env'
import type { ReminderStateDto } from './dto/reminder.dto'

@Injectable()
export class RemindersService {
  private readonly logger = new Logger('StudyReminders')
  private readonly sendReminders: SendStudyReminders
  private readonly changeReminders: ChangeStudyReminders

  constructor(
    private readonly prisma: PrismaService,
    reminders: PrismaStudyReminderRepository,
    tokens: UnsubscribeTokensService,
    @Inject(MAILER) mailer: IMailer,
  ) {
    this.sendReminders = new SendStudyReminders(reminders, mailer, tokens)
    this.changeReminders = new ChangeStudyReminders(reminders, tokens)
  }

  async sendDue(): Promise<SendStudyRemindersResult> {
    const result = await this.sendReminders.execute({ appUrl: getWebOrigin() })
    this.logger.log(`Study reminders: ${result.sent} sent, ${result.failed} failed`)
    return result
  }

  async unsubscribeByToken(token: string): Promise<void> {
    try {
      await this.changeReminders.unsubscribeByToken(token)
    } catch (error) {
      if (error instanceof InvalidUnsubscribeTokenError) throw new BadRequestException(error.message)
      throw error
    }
  }

  // Asked only where the reminder does go out: a yes must be worth something.
  async getPreference(userId: string): Promise<ReminderStateDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, studyReminders: true, remindersAskedAt: true } })
    if (!user) throw new NotFoundException('User not found.')
    const ask = !user.studyReminders && !user.remindersAskedAt && !isGuestEmail(user.email) && isStudyReminderSchedulerEnabled()
    return { enabled: user.studyReminders, ask }
  }

  async setPreference(userId: string, enabled: boolean): Promise<ReminderStateDto> {
    await this.changeReminders.forUser(userId, enabled)
    return this.getPreference(userId)
  }
}
