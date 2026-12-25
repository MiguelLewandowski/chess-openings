import { Injectable } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { CheckoutService } from './checkout.service'

// It runs where Stripe is set up (see AppModule).
@Injectable()
export class CheckoutScheduler {
  constructor(private readonly checkout: CheckoutService) {}

  @Cron('5-59/10 * * * *', { name: 'pending-checkout' })
  async run(): Promise<void> {
    await this.checkout.finishReturns()
    await this.checkout.tellBuyers()
  }
}
