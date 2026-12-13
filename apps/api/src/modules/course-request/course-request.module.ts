import { Module } from '@nestjs/common'
import { AdminCourseRequestController, CourseRequestController } from './course-request.controller'
import { CourseRequestService } from './course-request.service'
import { PrismaCourseRequestRepository } from '../../infrastructure/repositories/prisma-course-request.repository'

@Module({
  controllers: [CourseRequestController, AdminCourseRequestController],
  providers: [CourseRequestService, PrismaCourseRequestRepository],
})
export class CourseRequestModule {}
