import type { ProductEvent } from '../metrics/ProductEvent'

export interface IProductEventRepository {
  // Stores the event unless one with the same key exists. True when it was stored.
  recordOnce(event: ProductEvent): Promise<boolean>
  // Distinct visitors already counted from this address hash on this day.
  countVisitors(day: string, address: string): Promise<number>
  lessonExists(lessonId: string): Promise<boolean>
}
