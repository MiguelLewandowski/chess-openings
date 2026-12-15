import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'
import {
  ChangeStudyReminders,
  InvalidUnsubscribeTokenError,
  SendStudyReminders,
  type IMailer,
  type SendStudyRemindersResult,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaStudyReminderRepository } from '../../infrastructure/repositories/prisma-study-reminder.repository'
import { UnsubscribeTokensService } from '../../infrastructure/services/unsubscribe-tokens.service'
import { MAILER } from '../../infrastructure/services/mailer'
import { getWebOrigin } from '../../common/env'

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

  async changeByToken(token: string, enabled: boolean): Promise<void> {
    try {
      await this.changeReminders.byToken(token, enabled)
    } catch (error) {
      if (error instanceof InvalidUnsubscribeTokenError) throw new BadRequestException(error.message)
      throw error
    }
  }

  async getPreference(userId: string): Promise<{ enabled: boolean }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { studyReminders: true } })
    if (!user) throw new NotFoundException('User not found.')
    return { enabled: user.studyReminders }
  }

  async setPreference(userId: string, enabled: boolean): Promise<{ enabled: boolean }> {
    await this.changeReminders.forUser(userId, enabled)
    return this.getPreference(userId)
  }
}
