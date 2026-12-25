import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { CheckoutService } from './checkout.service'

// It runs where Stripe is set up (see AppModule).
@Injectable()
export class CheckoutScheduler {
  private readonly logger = new Logger('Checkout')

  constructor(private readonly checkout: CheckoutService) {}

  @Cron('5-59/10 * * * *', { name: 'pending-returns' })
  async run(): Promise<void> {
    try {
      await this.checkout.finishReturns()
    } catch (error) {
      this.logger.error(`Pending returns run failed: ${error instanceof Error ? error.name : 'unknown'}`)
    }
  }
}
