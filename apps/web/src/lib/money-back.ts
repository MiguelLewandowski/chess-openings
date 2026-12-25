import { NO_BALANCE, isStuck, type CoursePrice, type Currency, type PresaleTally, type ReturnReason, type ReturnState } from '@chess-openings/domain'

// A date crosses the wire as text.
export type AdminPrice = Omit<CoursePrice, 'calledOffAt'> & { calledOffAt: string | null }

export interface Presale {
  course: string
  currency: Currency
  arrivesOn: string | null
  calledOffAt: string | null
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
