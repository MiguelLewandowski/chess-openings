import { Module } from '@nestjs/common'
import { MailerModule } from '../../infrastructure/mailer.module'
import { PrismaCourseSaleRepository } from '../../infrastructure/repositories/prisma-course-sale.repository'
import { HotmartNoticeReader, KiwifyNoticeReader } from '../../infrastructure/services/sale-notice-readers'
import { AdminSaleController } from './admin-sale.controller'
import { SaleNoticeController } from './sale-notice.controller'
import { SaleScheduler } from './sale.scheduler'
import { SaleService } from './sale.service'

@Module({
  imports: [MailerModule],
  controllers: [SaleNoticeController, AdminSaleController],
  providers: [SaleService, SaleScheduler, PrismaCourseSaleRepository, HotmartNoticeReader, KiwifyNoticeReader],
  exports: [SaleService],
})
export class SaleModule {}
