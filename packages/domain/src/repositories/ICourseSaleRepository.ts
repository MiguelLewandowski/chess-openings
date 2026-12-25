import type { CourseSale, SaleKey, SalesPlatform } from '../entities/CourseSale'
import type { Language } from '../entities/Language'
import type { SaleAlertReason } from '../entities/SaleAlert'

export interface ICourseSaleRepository {
  // The course a product of a platform opens; null when nobody linked it.
  findCourseOf(platform: SalesPlatform, productId: string): Promise<string | null>
  linkProduct(platform: SalesPlatform, productId: string, course: string): Promise<void>
  find(key: SaleKey): Promise<CourseSale | null>
  // The sale's code already opened the course in someone's account.
  isOpened(key: SaleKey): Promise<boolean>
  // The approved sales of a product that still have no code.
  findWithoutCode(platform: SalesPlatform, productId: string): Promise<SaleKey[]>
  // Stores what `decide` makes of the sale, with the sale locked meanwhile, so two notices of the
  // same order never make two codes. A new code is created with it, for one use. A sale that ends
  // up REVERSED loses the access its code gave, and the code stops working; one that leaves REVERSED
  // gets its code working again.
  change(key: SaleKey, decide: (current: CourseSale | null) => CourseSale): Promise<CourseSale>
  // Takes the turn to e-mail the code; false when it already left or someone else has the turn. A
  // turn taken before `staleBefore` was lost with its process, and is up for grabs.
  claimDelivery(key: SaleKey, now: Date, staleBefore: Date): Promise<boolean>
  releaseDelivery(key: SaleKey): Promise<void>
  // Takes the turn to tell the house about a sale; false when this reason was already told.
  claimAlert(key: SaleKey, reason: SaleAlertReason): Promise<boolean>
  releaseAlert(key: SaleKey, reason: SaleAlertReason): Promise<void>
  // Approved sales, untouched since `before`, whose code did not leave and nobody was told why.
  findUnsettled(before: Date): Promise<SaleKey[]>
  setDelivery(key: SaleKey, email: string, emailedAt: Date): Promise<void>
  // What the buyer chose on the house's own checkout, and whether the course of their presale was made
  // already; null for a sale of another platform.
  boughtHere(key: SaleKey): Promise<{ language: Language; delivered: boolean } | null>
  // The course as the buyer knows it. `arrivesOn`: the day promised for one still being made.
  courseTitle(course: string): Promise<{ name: string; language: Language; arrivesOn: string | null } | null>
}
