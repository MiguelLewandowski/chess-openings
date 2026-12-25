const HOUR_MS = 60 * 60 * 1000

// Longer than the mail server's slowest answer.
export const NOTICE_TURN_MS = 10 * 60 * 1000
export const NOTICE_RETRY_MS = HOUR_MS
// An address that never works is not tried for ever: after this, only if asked for again.
export const NOTICE_ASKED_MS = 48 * HOUR_MS

// Where the e-mail "your course has arrived" of one purchase is.
export interface NoticeTimes {
  // The administrator asked for it.
  arrivalAskedAt: Date | null
  // Someone is sending it, or was when the process died or the mail server went quiet.
  arrivalSendingAt: Date | null
  arrivalFailedAt: Date | null
  // It left. Never cleared, whatever happens to the course afterwards.
  arrivalToldAt: Date | null
}

// UNSURE: it may have left or not. The site never sends it again by itself: a person decides.
export type NoticeStep = 'TOLD' | 'SENDING' | 'FAILED' | 'UNSURE' | 'TO_TELL'

export function noticeStep({ arrivalAskedAt, arrivalSendingAt, arrivalFailedAt, arrivalToldAt }: NoticeTimes, now: Date): NoticeStep {
  const olderThan = (date: Date, ms: number) => now.getTime() - date.getTime() >= ms
  if (arrivalToldAt) return 'TOLD'
  if (arrivalSendingAt && olderThan(arrivalSendingAt, NOTICE_TURN_MS)) return 'UNSURE'
  if (arrivalFailedAt) return 'FAILED'
  return arrivalAskedAt && !olderThan(arrivalAskedAt, NOTICE_ASKED_MS) ? 'SENDING' : 'TO_TELL'
}
