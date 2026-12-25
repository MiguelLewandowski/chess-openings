import type { CourseStatus } from '../entities/CourseAccess'

export interface CourseDraftState {
  // The course (see courseKeyOf).
  course: string
  status: CourseStatus
  // The secret of the preview link; null in a course that never was a draft.
  previewKey: string | null
}

// Every write covers all the paths of a family: they are one course.
export interface ICourseDraftRepository {
  find(course: string): Promise<CourseDraftState | null>
  findByPreviewKey(previewKey: string): Promise<CourseDraftState | null>
  // The names of a lesson of a draft this user opened; null for any other lesson.
  findOpenLesson(userId: string, lessonId: string): Promise<{ course: string; lesson: string } | null>
  // Saves the state and ends the accesses the secret link had given, as one step.
  save(state: CourseDraftState): Promise<void>
}
