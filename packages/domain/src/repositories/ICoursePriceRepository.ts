import type { CoursePrice } from '../entities/CoursePrice'

export interface ICoursePriceRepository {
  find(course: string): Promise<CoursePrice | null>
  // A free course sells nothing, and a draft has no page to say what is being bought.
  isSellable(course: string): Promise<boolean>
  // Replaces the whole price, the end of a presale included.
  save(price: CoursePrice): Promise<void>
  remove(course: string): Promise<void>
}
