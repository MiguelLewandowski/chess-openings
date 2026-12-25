import { Module } from '@nestjs/common'
import { MailerModule } from '../../infrastructure/mailer.module'
import { PrismaAccessCodeRepository } from '../../infrastructure/repositories/prisma-access-code.repository'
import { PrismaAccountRepository } from '../../infrastructure/repositories/prisma-account.repository'
import { PrismaCourseAccessRepository } from '../../infrastructure/repositories/prisma-course-access.repository'
import { PrismaCoursePriceRepository } from '../../infrastructure/repositories/prisma-course-price.repository'
import { PrismaCoursePurchaseRepository } from '../../infrastructure/repositories/prisma-course-purchase.repository'
import { PrismaCourseSaleRepository } from '../../infrastructure/repositories/prisma-course-sale.repository'
import { StripeCheckoutGateway } from '../../infrastructure/services/stripe-checkout.gateway'
import { SaleModule } from '../sale/sale.module'
import { CheckoutController } from './checkout.controller'
import { CheckoutScheduler } from './checkout.scheduler'
import { CheckoutService } from './checkout.service'

@Module({
  imports: [MailerModule, SaleModule],
  controllers: [CheckoutController],
  providers: [
    CheckoutService,
    CheckoutScheduler,
    StripeCheckoutGateway,
    PrismaCoursePriceRepository,
    PrismaCoursePurchaseRepository,
    PrismaCourseSaleRepository,
    PrismaCourseAccessRepository,
    PrismaAccessCodeRepository,
    PrismaAccountRepository,
  ],
})
export class CheckoutModule {}
