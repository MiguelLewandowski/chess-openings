import type { CoursePrice } from '../entities/CoursePrice'

export interface ICoursePriceRepository {
  find(course: string): Promise<CoursePrice | null>
}
