import { Module } from '@nestjs/common'
import { PrismaDataRetentionRepository } from '../../infrastructure/repositories/prisma-data-retention.repository'
import { RetentionScheduler } from './retention.scheduler'
import { RetentionService } from './retention.service'

@Module({
  providers: [RetentionService, RetentionScheduler, PrismaDataRetentionRepository],
})
export class RetentionModule {}
