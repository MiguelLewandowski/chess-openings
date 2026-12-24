import type { AccessSource } from '../entities/CourseAccess'

export interface ICourseAccessRepository {
  // An access to keep. A PREVIEW is not one: it ends with the draft, so it never stands in for a code.
  hasAccess(userId: string, course: string): Promise<boolean>
  // A course exists while some opening has it as its family or, without one, as its slug.
  courseExists(course: string): Promise<boolean>
  // Creates the access, or keeps the one already there. Any other source replaces a PREVIEW.
  grant(userId: string, course: string, source: AccessSource): Promise<void>
  revoke(userId: string, course: string): Promise<void>
}
