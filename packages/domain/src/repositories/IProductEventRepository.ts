import type { ProductEvent, VisitorEventType } from '../metrics/ProductEvent'

export interface IProductEventRepository {
  // Stores the event unless one with the same key exists. True when it was stored.
  recordOnce(event: ProductEvent): Promise<boolean>
  // Distinct visitors whose event of this type, about the same course and place, was already counted
  // from this address hash on this day.
  countVisitors(event: { type: VisitorEventType } & Pick<ProductEvent, 'day' | 'address' | 'course' | 'place'>): Promise<number>
  lessonExists(lessonId: string): Promise<boolean>
  // The published course a page is about, from the slug of the course or of one of its paths. The
  // lessons that teach the rules are nobody's course to sell: null.
  publishedCourse(slug: string): Promise<string | null>
}
