import { describe, expect, it } from 'vitest'
import { centsOf, formatMoney, typedAmount } from '../money'

const plain = (text: string) => text.replace(/\s/g, ' ')

it('writes a price the way each language does, with cents only when there are any', () => {
  expect(plain(formatMoney('en', 2000, 'USD'))).toBe('$20')
  expect(plain(formatMoney('en', 2050, 'USD'))).toBe('$20.50')
  expect(plain(formatMoney('pt', 2000, 'USD'))).toBe('US$ 20')
  expect(plain(formatMoney('es', 2050, 'USD'))).toBe('USD 20.50')
})

describe('centsOf', () => {
  it.each([
    ['20', 2000],
    [' 20.5 ', 2050],
    ['20,50', 2050],
    ['0.99', 99],
    ['', null],
    ['1.000', null],
    ['$20', null],
    ['-5', null],
  ])('%j', (typed, cents) => expect(centsOf(typed)).toBe(cents))

  it('reads back what the field shows', () => {
    for (const cents of [2000, 2050, 99]) expect(centsOf(typedAmount(cents))).toBe(cents)
    expect(typedAmount(null)).toBe('')
  })
})
