import type { ICourseAccessRepository } from '../repositories/ICourseAccessRepository'

export class CourseNotFoundError extends Error {
  constructor(readonly course: string) {
    super(`O curso '${course}' não existe.`)
  }
}

export interface CourseAccessInput {
  userId: string
  course: string
}

// An admin opens a course by hand (a creator's guest, a refund fixed by hand, a tester).
export class GrantCourseAccess {
  constructor(private readonly access: ICourseAccessRepository) {}

  async execute({ userId, course }: CourseAccessInput): Promise<void> {
    if (!(await this.access.courseExists(course))) throw new CourseNotFoundError(course)
    await this.access.grant(userId, course, 'ADMIN')
  }
}

export class RevokeCourseAccess {
  constructor(private readonly access: ICourseAccessRepository) {}

  async execute({ userId, course }: CourseAccessInput): Promise<void> {
    await this.access.revoke(userId, course)
  }
}
