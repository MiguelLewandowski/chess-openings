import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { SaleService } from './sale.service'

// Every ten minutes, the purchases left halfway: a deploy in the middle of an e-mail, or a mail
// server that was down. It runs where a sales platform is set up (see AppModule).
@Injectable()
export class SaleScheduler {
  private readonly logger = new Logger('Sales')

  constructor(private readonly sales: SaleService) {}

  @Cron('*/10 * * * *', { name: 'pending-sales' })
  async run(): Promise<void> {
    try {
      await this.sales.settlePending()
    } catch (error) {
      this.logger.error(`Pending sales run failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}
