import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { PrismaStudyReminderRepository } from '../../infrastructure/repositories/prisma-study-reminder.repository'
import { UnsubscribeTokensService } from '../../infrastructure/services/unsubscribe-tokens.service'
import { MailerModule } from '../../infrastructure/mailer.module'
import { RemindersController } from './reminders.controller'
import { RemindersScheduler } from './reminders.scheduler'
import { RemindersService } from './reminders.service'

@Module({
  imports: [AuthModule, MailerModule],
  controllers: [RemindersController],
  providers: [RemindersService, RemindersScheduler, PrismaStudyReminderRepository, UnsubscribeTokensService],
})
export class RemindersModule {}
