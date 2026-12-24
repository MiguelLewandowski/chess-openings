import { Module } from '@nestjs/common'
import { AdminCourseRequestController, CourseRequestController } from './course-request.controller'
import { CourseRequestService } from './course-request.service'
import { PrismaCourseRequestRepository } from '../../infrastructure/repositories/prisma-course-request.repository'
import { DailyVisitorHasher } from '../../infrastructure/services/daily-visitor-hasher'

@Module({
  controllers: [CourseRequestController, AdminCourseRequestController],
  providers: [CourseRequestService, PrismaCourseRequestRepository, DailyVisitorHasher],
})
export class CourseRequestModule {}
