import type { Currency } from '../entities/CoursePrice'
import type { CoursePayment } from '../entities/CoursePurchase'
import type { Language } from '../entities/Language'

export interface NewCheckout {
  course: string
  courseName: string
  language: Language
  currency: Currency
  amount: number
  presale: boolean
  // null: whoever has no account yet; the code opens the course after they create it.
  buyer: { userId: string; email: string } | null
  webOrigin: string
}

// The company that takes the card. The buyer pays on its own page: no card number passes here.
export interface ICheckoutGateway {
  // The page to send the buyer to.
  open(checkout: NewCheckout): Promise<{ url: string }>
  // The payment of a page the buyer came back from; null when there is no such page or no payment yet.
  paymentOf(checkoutId: string): Promise<string | null>
  // null: not a payment of a course.
  find(paymentId: string): Promise<CoursePayment | null>
  // Asks for the whole amount to go back. `attempt` tells a new try from the same one sent twice.
  returnMoney(paymentId: string, attempt: number): Promise<void>
}

// The company refused, in its own word ("balance_insufficient").
export class CheckoutRefusedError extends Error {
  constructor(readonly problem: string) {
    super(`Checkout refused: ${problem}`)
    this.name = 'CheckoutRefusedError'
  }
}
