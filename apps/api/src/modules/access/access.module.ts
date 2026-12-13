import { Module } from '@nestjs/common'
import { AccessController } from './access.controller'
import { AdminAccessController } from './admin-access.controller'
import { AccessService } from './access.service'
import { PrismaAccessCodeRepository } from '../../infrastructure/repositories/prisma-access-code.repository'
import { PrismaCourseAccessRepository } from '../../infrastructure/repositories/prisma-course-access.repository'

@Module({
  controllers: [AccessController, AdminAccessController],
  providers: [AccessService, PrismaAccessCodeRepository, PrismaCourseAccessRepository],
})
export class AccessModule {}
