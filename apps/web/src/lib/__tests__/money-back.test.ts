import { describe, expect, it } from 'vitest'
import type { ReturnState } from '@chess-openings/domain'
import { canRetry, moneyBackStep, type MoneyBack } from '../money-back'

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
