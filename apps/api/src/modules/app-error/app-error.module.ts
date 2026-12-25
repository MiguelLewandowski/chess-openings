import { Module } from '@nestjs/common'
import { MailerModule } from '../../infrastructure/mailer.module'
import { PrismaAppErrorRepository } from '../../infrastructure/repositories/prisma-app-error.repository'
import { DailyVisitorHasher } from '../../infrastructure/services/daily-visitor-hasher'
import { AdminAppErrorController, AppErrorController } from './app-error.controller'
import { AppErrorScheduler } from './app-error.scheduler'
import { AppErrorService } from './app-error.service'
import { ErrorInbox } from './error-inbox'

@Module({
  imports: [MailerModule],
  controllers: [AppErrorController, AdminAppErrorController],
  // ErrorInbox also serves HttpExceptionFilter, which takes it from the app (see configureApp).
  providers: [AppErrorService, AppErrorScheduler, ErrorInbox, PrismaAppErrorRepository, DailyVisitorHasher],
})
export class AppErrorModule {}
