import type { CourseOffer } from '../read-models/opening.read-model'

export interface ICourseOfferRepository {
  courseExists(course: string): Promise<boolean>
  save(course: string, offer: CourseOffer): Promise<void>
  // null removes the video. false: there is no such lesson.
  setLessonVideo(lessonId: string, videoUrl: string | null): Promise<boolean>
}
