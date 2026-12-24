import { Module } from '@nestjs/common'
import { AdminCourseController } from './admin-course.controller'
import { CoursePreviewController } from './course-preview.controller'
import { CourseService } from './course.service'
import { PrismaCourseAccessRepository } from '../../infrastructure/repositories/prisma-course-access.repository'
import { PrismaCourseDraftRepository } from '../../infrastructure/repositories/prisma-course-draft.repository'
import { PrismaCourseOfferRepository } from '../../infrastructure/repositories/prisma-course-offer.repository'
import { SecretTokensService } from '../../infrastructure/services/secret-tokens.service'

@Module({
  controllers: [AdminCourseController, CoursePreviewController],
  providers: [CourseService, PrismaCourseAccessRepository, PrismaCourseDraftRepository, PrismaCourseOfferRepository, SecretTokensService],
})
export class CourseModule {}
