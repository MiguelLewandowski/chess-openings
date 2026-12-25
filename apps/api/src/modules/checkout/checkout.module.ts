import { Module } from '@nestjs/common'
import { MailerModule } from '../../infrastructure/mailer.module'
import { PrismaAccessCodeRepository } from '../../infrastructure/repositories/prisma-access-code.repository'
import { PrismaAccountRepository } from '../../infrastructure/repositories/prisma-account.repository'
import { PrismaArrivalNoticeRepository } from '../../infrastructure/repositories/prisma-arrival-notice.repository'
import { PrismaCourseAccessRepository } from '../../infrastructure/repositories/prisma-course-access.repository'
import { PrismaCourseOfferRepository } from '../../infrastructure/repositories/prisma-course-offer.repository'
import { PrismaCoursePriceRepository } from '../../infrastructure/repositories/prisma-course-price.repository'
import { PrismaCoursePurchaseRepository } from '../../infrastructure/repositories/prisma-course-purchase.repository'
import { PrismaCourseSaleRepository } from '../../infrastructure/repositories/prisma-course-sale.repository'
import { StripeCheckoutGateway } from '../../infrastructure/services/stripe-checkout.gateway'
import { SaleModule } from '../sale/sale.module'
import { AdminCheckoutController } from './admin-checkout.controller'
import { AdminCheckoutService } from './admin-checkout.service'
import { CheckoutController } from './checkout.controller'
import { CheckoutScheduler } from './checkout.scheduler'
import { CheckoutService } from './checkout.service'

@Module({
  imports: [MailerModule, SaleModule],
  controllers: [CheckoutController, AdminCheckoutController],
  providers: [
    CheckoutService,
    CheckoutScheduler,
    AdminCheckoutService,
    StripeCheckoutGateway,
    PrismaCoursePriceRepository,
    PrismaCourseOfferRepository,
    PrismaCoursePurchaseRepository,
    PrismaArrivalNoticeRepository,
    PrismaCourseSaleRepository,
    PrismaCourseAccessRepository,
    PrismaAccessCodeRepository,
    PrismaAccountRepository,
  ],
})
export class CheckoutModule {}
