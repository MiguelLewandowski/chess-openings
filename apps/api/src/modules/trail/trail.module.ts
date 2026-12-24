import { Module } from '@nestjs/common'
import { TrailController } from './trail.controller'
import { TrailService } from './trail.service'
import { PrismaTrailAnswerRepository } from '../../infrastructure/repositories/prisma-trail-answer.repository'

@Module({
  controllers: [TrailController],
  providers: [TrailService, PrismaTrailAnswerRepository],
})
export class TrailModule {}
