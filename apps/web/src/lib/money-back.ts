import { NO_BALANCE, isStuck, type CoursePrice, type Currency, type PresaleTally, type ReturnReason, type ReturnState } from '@chess-openings/domain'

// A date crosses the wire as text.
export type AdminPrice = Omit<CoursePrice, 'calledOffAt'> & { calledOffAt: string | null }

// The e-mail that tells who bought in the presale that the course arrived, in numbers of purchases.
export interface Arrival {
  // Published, with lessons, and no longer being made.
  ready: boolean
  toTell: number
  sending: number
  failed: number
  // May have left or not.
  unsure: number
  told: number
}

export interface Presale {
  course: string
  currency: Currency
  arrivesOn: string | null
  calledOffAt: string | null
  // null while the course is promised for a day, or called off.
  arrival: Arrival | null
  // Buyers who wait for the course; and, once called off, the money that is back and the one that is not.
  waiting: PresaleTally
  returned: PresaleTally
  notReturned: PresaleTally
}

export interface MoneyBack {
  paymentId: string
  course: string
  amount: number
  currency: string
  paidAt: string
  disputed: boolean
  returnReason: ReturnReason | null
  returnState: ReturnState | null
  returnProblem: string | null
}

export interface AdminCheckout {
  mode: 'OFF' | 'TEST' | 'LIVE'
  noticesReady: boolean
  noticeUrl: string | null
  presales: Presale[]
  unfinished: number
  returns: MoneyBack[]
}

export type MoneyBackStep = 'done' | 'onItsWay' | 'noBalance' | 'refused' | 'disputed'

// Where the money of a return is. Only `done` is money returned.
export function moneyBackStep(back: Pick<MoneyBack, 'returnState' | 'returnProblem'>): MoneyBackStep {
  if (back.returnState === null) return 'disputed'
  if (back.returnState === 'DONE') return 'done'
  if (!isStuck(back)) return 'onItsWay'
  // A return that failed for lack of balance is over: it only leaves if asked for again.
  return back.returnState !== 'FAILED' && NO_BALANCE.includes(back.returnProblem ?? '') ? 'noBalance' : 'refused'
}

export const isMoving = ({ returns }: Pick<AdminCheckout, 'returns'>): boolean => returns.some((back) => moneyBackStep(back) === 'onItsWay')

// The button to ask again only makes sense for what the payment company did not take.
export const canRetry = ({ returns }: Pick<AdminCheckout, 'returns'>): boolean =>
  returns.some(({ returnState, returnProblem }) => returnState === 'FAILED' || (returnState === 'ASKED' && returnProblem !== null))

export type TellStep = 'send' | 'retry' | 'again'

// The one button to offer about the notice, and how many e-mails it sends. `again` may repeat an
// e-mail, so it only comes up when there is nothing else to send.
export function nextTell({ ready, toTell, sending, failed, unsure }: Arrival): { step: TellStep; count: number } | null {
  if (!ready || sending > 0) return null
  if (toTell > 0) return { step: 'send', count: toTell + failed }
  if (failed > 0) return { step: 'retry', count: failed }
  return unsure > 0 ? { step: 'again', count: unsure } : null
}
