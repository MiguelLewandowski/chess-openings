import type { ReturnReason } from '@chess-openings/domain'
import type { Messages } from '@/i18n/messages'
import { apiErrorCode } from './api-error'
import { apiErrorStatus } from './sparring'

/** What became of a purchase, as the API answers whoever comes back from paying. */
export type PurchaseOutcome =
  | { status: 'WAITING' }
  | { status: 'OPENED'; course: string }
  // Paid without an account: the code opens the course in the one they create.
  | { status: 'CODE'; course: string; code: string }
  | { status: 'RETURNED'; course: string; reason: ReturnReason | 'DISPUTED' }

export type PurchaseProblem = keyof Messages['purchase']['problems']

const PROBLEMS = ['COUNTRY_CLOSED', 'CARD_NOT_SERVED', 'COURSE_NOT_FOR_SALE', 'COURSE_ALREADY_OWNED'] as const satisfies readonly PurchaseProblem[]

/** Why the page to pay did not open, from what the API answered. */
export function purchaseProblem(error: unknown): PurchaseProblem {
  if (apiErrorStatus(error) === 429) return 'TOO_MANY'
  const code = apiErrorCode(error)
  return PROBLEMS.find((known) => known === code) ?? 'UNKNOWN'
}

/** The words for money that goes back: a disputed purchase is the bank's to decide, not returned yet. */
export function returnedWords(reason: ReturnReason | 'DISPUTED', t: Messages['purchase']['back']): { title: string; body: string } {
  if (reason === 'DISPUTED') return { title: t.disputed, body: t.disputedBody }
  return { title: t.returned, body: `${t.reasons[reason]} ${t.whole}` }
}
