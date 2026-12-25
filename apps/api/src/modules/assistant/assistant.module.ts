import { Module } from '@nestjs/common'
import { AnswerCheckerService } from '../../infrastructure/assistant/answer-checker.service'
import { ClaudeAssistantService } from '../../infrastructure/assistant/claude-assistant.service'
import { PositionReaderService } from '../../infrastructure/assistant/position-reader.service'
import { PrismaAssistantUsageRepository } from '../../infrastructure/repositories/prisma-assistant-usage.repository'
import { PrismaLessonMaterialRepository } from '../../infrastructure/repositories/prisma-lesson-material.repository'
import { AdminAssistantController } from './admin-assistant.controller'
import { AssistantController } from './assistant.controller'
import { AssistantService } from './assistant.service'
import { CourseQuestionsService } from './course-questions.service'

@Module({
  controllers: [AssistantController, AdminAssistantController],
  providers: [AssistantService, CourseQuestionsService, PositionReaderService, AnswerCheckerService, ClaudeAssistantService, PrismaLessonMaterialRepository, PrismaAssistantUsageRepository],
})
export class AssistantModule {}
