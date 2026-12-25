import type { Language } from '../entities/Language'

export interface ArrivalNotice {
  email: string
  // The one the buyer paid in.
  language: Language
  // The code that opens the course, while no account used it.
  code: string | null
}

export interface ArrivedCourse {
  name: string
  // null when the course has more than one path to choose from.
  firstLessonId: string | null
}

// The buyers of a presale and the e-mail that tells them the course arrived. Only purchases that stay
// with the buyer count: neither returned nor disputed, and with an address.
export interface IArrivalNoticeRepository {
  // null while the course cannot be studied whole: still being made, called off, a draft or empty.
  findArrived(course: string): Promise<ArrivedCourse | null>
  // Marks the notices that did not leave as asked for. `unsureBefore`: also those whose turn, taken
  // before it, never ended.
  ask(course: string, now: Date, unsureBefore: Date | null): Promise<void>
  // Asked for since `askedSince`, with nobody sending them, and not failed after `failedBefore`.
  findToTell(askedSince: Date, failedBefore: Date): Promise<{ paymentId: string; course: string }[]>
  // Takes the turn to send it; null when it is no longer to be sent.
  claim(paymentId: string, now: Date, askedSince: Date, failedBefore: Date): Promise<ArrivalNotice | null>
  // It certainly did not leave: the turn goes back.
  setFailed(paymentId: string, now: Date): Promise<void>
  setTold(paymentId: string, now: Date): Promise<void>
}
