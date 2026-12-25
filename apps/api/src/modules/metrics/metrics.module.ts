import { Module } from '@nestjs/common'
import { AdminMetricsController, EventsController } from './metrics.controller'
import { CourseLadderService } from './course-ladder.service'
import { MetricsService } from './metrics.service'
import { PrismaProductEventRepository } from '../../infrastructure/repositories/prisma-product-event.repository'
import { DailyVisitorHasher } from '../../infrastructure/services/daily-visitor-hasher'

@Module({
  controllers: [EventsController, AdminMetricsController],
  providers: [MetricsService, CourseLadderService, PrismaProductEventRepository, DailyVisitorHasher],
  // The sign-up is recorded by AuthService.
  exports: [MetricsService],
})
export class MetricsModule {}
