import type { ProductEvent } from '../metrics/ProductEvent'

export interface IProductEventRepository {
  // Stores the event unless one with the same key exists. True when it was stored.
  recordOnce(event: ProductEvent): Promise<boolean>
}
