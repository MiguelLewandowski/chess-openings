import type { CourseStatus } from '../entities/CourseAccess'

export interface CourseDraftState {
  // The course (see courseKeyOf).
  course: string
  status: CourseStatus
  // The secret of the preview link; null in a course that never was a draft.
  previewKey: string | null
}

// A lesson of a draft, for the note about it.
export interface OpenDraftLesson {
  course: string
  lesson: string
  // What the lesson says at the position asked for; null when it says nothing there.
  current: string | null
  // The name of who opened it; null for a guest.
  reader: string | null
}

// Every write covers all the paths of a family: they are one course.
export interface ICourseDraftRepository {
  find(course: string): Promise<CourseDraftState | null>
  findByPreviewKey(previewKey: string): Promise<CourseDraftState | null>
  // A lesson of a draft this user may open; null for any other lesson.
  findOpenLesson(userId: string, lessonId: string, fen: string | null): Promise<OpenDraftLesson | null>
  // Saves the state and ends the accesses the secret link had given, as one step.
  save(state: CourseDraftState): Promise<void>
}
