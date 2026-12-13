import type { CourseRequest } from '../entities/CourseRequest'

export interface ICourseRequestRepository {
  // Stores the request unless the same requester already asked for this family and color on
  // the same day. True when it was stored.
  recordOnce(request: CourseRequest): Promise<boolean>
}
