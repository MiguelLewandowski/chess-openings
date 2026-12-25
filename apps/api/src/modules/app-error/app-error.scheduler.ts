import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { areErrorAlertsEnabled } from '../../common/env'
import { AppErrorService } from './app-error.service'

// Every five minutes: a new error is told soon, with whoever else met it in between.
@Injectable()
export class AppErrorScheduler {
  private readonly logger = new Logger('AppErrors')

  constructor(private readonly errors: AppErrorService) {}

  @Cron('*/5 * * * *', { name: 'error-alerts' })
  async run(): Promise<void> {
    if (!areErrorAlertsEnabled()) return
    try {
      await this.errors.tell()
    } catch (error) {
      // The mail server's answer may quote an address: only the kind of failure.
      this.logger.error(`The owner was not told about an error: ${error instanceof Error ? error.name : 'unknown'}`)
    }
  }
}
