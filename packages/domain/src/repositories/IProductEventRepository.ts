import type { ProductEvent, VisitorEventType } from '../metrics/ProductEvent'

export interface IProductEventRepository {
  // Stores the event unless one with the same key exists. True when it was stored.
  recordOnce(event: ProductEvent): Promise<boolean>
  // Distinct visitors whose event of this type was already counted from this address hash on this day.
  countVisitors(type: VisitorEventType, day: string, address: string): Promise<number>
  lessonExists(lessonId: string): Promise<boolean>
}
