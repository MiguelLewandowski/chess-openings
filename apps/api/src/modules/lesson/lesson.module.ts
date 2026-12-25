import { Module } from '@nestjs/common'
import { PrismaAssistantUsageRepository } from '../../infrastructure/repositories/prisma-assistant-usage.repository'
import { LessonController } from './lesson.controller'
import { LessonService } from './lesson.service'

@Module({
  controllers: [LessonController],
  providers: [LessonService, PrismaAssistantUsageRepository],
})
export class LessonModule {}
