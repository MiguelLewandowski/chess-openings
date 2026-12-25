import { describe, expect, it } from 'vitest'
import type { ReturnState } from '@chess-openings/domain'
import { canRetry, moneyBackStep, nextTell, type Arrival, type MoneyBack } from '../money-back'

const back = (returnState: ReturnState | null, returnProblem: string | null = null) => ({ returnState, returnProblem }) as MoneyBack

describe('where the money of a return is', () => {
  it.each([
    [back('DONE'), 'done', false],
    [back('ASKED'), 'onItsWay', false],
    [back('PENDING'), 'onItsWay', false],
    [back('ASKED', 'balance_insufficient'), 'noBalance', true],
    [back('PENDING', 'insufficient_funds'), 'noBalance', false],
    [back('FAILED', 'insufficient_funds'), 'refused', true],
    [back('FAILED', 'lost_or_stolen_card'), 'refused', true],
    [back('ASKED', 'charge_not_refundable'), 'refused', true],
    [back(null), 'disputed', false],
  ])('%o: %s', (row, step, retry) => {
    expect(moneyBackStep(row)).toBe(step)
    expect(canRetry({ returns: [row] })).toBe(retry)
  })
})

describe('the button that tells the buyers of a presale', () => {
  const arrival = (over: Partial<Arrival>): Arrival => ({ ready: true, toTell: 0, sending: 0, failed: 0, unsure: 0, told: 0, ...over })
  it.each([
    ['says how many get it, with the ones that failed', { toTell: 2, failed: 1, unsure: 1, told: 4 }, { step: 'send', count: 3 }],
    ['tries the ones that failed', { failed: 1, unsure: 1, told: 4 }, { step: 'retry', count: 1 }],
    ['offers to repeat only when nothing else is left', { unsure: 2, told: 4 }, { step: 'again', count: 2 }],
    ['is gone when all were told', { told: 4 }, null],
    ['waits while they leave', { toTell: 1, sending: 1 }, null],
    ['waits for the course', { ready: false, toTell: 3 }, null],
  ])('%s', (_, over, expected) => expect(nextTell(arrival(over))).toEqual(expected))
})
