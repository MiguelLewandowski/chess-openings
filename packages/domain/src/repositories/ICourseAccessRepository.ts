import type { AccessSource } from '../entities/CourseAccess'

export interface ICourseAccessRepository {
  hasAccess(userId: string, course: string): Promise<boolean>
  // A course exists while some opening has it as its family or, without one, as its slug.
  courseExists(course: string): Promise<boolean>
  // Creates the access, or keeps the one already there.
  grant(userId: string, course: string, source: AccessSource): Promise<void>
  revoke(userId: string, course: string): Promise<void>
}
