import type { CoursePayment, CoursePurchase, PresaleTally } from '../entities/CoursePurchase'

export interface SeenBefore {
  // The same account, or the same e-mail when one of the two has no account, keeps this course from
  // another payment.
  bought: boolean
  presaleCalledOff: boolean
  courseReady: boolean
}

export interface ICoursePurchaseRepository {
  // Stores what `decide` makes of the purchase. Purchases of the same course wait for each other
  // meanwhile, so of two at once only one is kept, and none slips past a presale being called off.
  record(payment: CoursePayment, decide: (current: CoursePurchase | null, seen: SeenBefore) => CoursePurchase): Promise<CoursePurchase>
  // Takes the turn to ask for the money back, and says which try it is; null when it is not to be asked
  // or someone took the turn after `staleBefore`.
  claimReturn(paymentId: string, now: Date, staleBefore: Date): Promise<number | null>
  setReturnProblem(paymentId: string, problem: string): Promise<void>
  // The returns to ask for, oldest first, that nobody took since `staleBefore`.
  findReturnsToAsk(staleBefore: Date): Promise<string[]>
  // Takes the turn to tell the buyer the money went back; null when it was told, is not to be, or there
  // is no address.
  claimReturnMail(paymentId: string, now: Date): Promise<CoursePurchase | null>
  releaseReturnMail(paymentId: string): Promise<void>
  // The buyer was told: the address goes.
  forgetEmail(paymentId: string): Promise<void>
  findReturnsToTell(): Promise<string[]>
  // The purchases that wait for the course (see awaitsCourse): what the presale would have to return.
  tallyPresale(course: string): Promise<PresaleTally>
  countPresaleBeingReturned(course: string): Promise<number>
  // Marks the presale as called off and the purchases that wait as to be returned, all at once. false, and
  // nothing changes, when they are no longer the ones in `agreed`.
  callOffPresale(course: string, agreed: PresaleTally, now: Date): Promise<boolean>
  // The returns that did not leave are asked for again now, without waiting for their turn.
  retryStuckReturns(): Promise<number>
}
