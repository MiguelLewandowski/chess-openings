import type { CourseSale, SaleKey, SalesPlatform } from '../entities/CourseSale'
import type { Language } from '../entities/Language'

export interface ICourseSaleRepository {
  // The course a product of a platform opens; null when nobody linked it.
  findCourseOf(platform: SalesPlatform, productId: string): Promise<string | null>
  linkProduct(platform: SalesPlatform, productId: string, course: string): Promise<void>
  find(key: SaleKey): Promise<CourseSale | null>
  // The approved sales of a product that still have no code.
  findWithoutCode(platform: SalesPlatform, productId: string): Promise<SaleKey[]>
  // Stores what `decide` makes of the sale, with the sale locked meanwhile, so two notices of the
  // same order never make two codes. A new code is created with it, for one use. A sale that ends
  // up REVERSED loses the access its code gave, and the code stops working.
  change(key: SaleKey, decide: (current: CourseSale | null) => CourseSale): Promise<CourseSale>
  setDelivery(key: SaleKey, email: string, emailedAt: Date): Promise<void>
  // The course as the buyer knows it.
  courseTitle(course: string): Promise<{ name: string; language: Language } | null>
}
