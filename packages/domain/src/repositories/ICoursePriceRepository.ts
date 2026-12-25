import type { CoursePrice } from '../entities/CoursePrice'

export interface ICoursePriceRepository {
  find(course: string): Promise<CoursePrice | null>
  // A free course sells nothing, and a draft has no page to say what is being bought.
  isSellable(course: string): Promise<boolean>
  // Replaces the whole price, the end of a presale included. `deliveredAt`: in the same step, every
  // purchase of a presale of this course not delivered yet becomes so, disputed ones included.
  save(price: CoursePrice, deliveredAt: Date | null): Promise<void>
  remove(course: string): Promise<void>
}
