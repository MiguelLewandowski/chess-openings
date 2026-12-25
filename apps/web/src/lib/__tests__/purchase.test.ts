import { describe, expect, it } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { countries } from '../countries'
import { purchaseProblem, returnedWords } from '../purchase'

const refusal = (status: number, code: string) => new Error(`API error ${status}: ${JSON.stringify({ code, message: 'x' })}`)

describe('why the page to pay did not open', () => {
  it('is what the API said, or that nothing was charged', () => {
    expect(purchaseProblem(refusal(403, 'COUNTRY_CLOSED'))).toBe('COUNTRY_CLOSED')
    expect(purchaseProblem(refusal(403, 'CARD_NOT_SERVED'))).toBe('CARD_NOT_SERVED')
    expect(purchaseProblem(refusal(503, 'CHECKOUT_UNAVAILABLE'))).toBe('UNKNOWN')
    expect(purchaseProblem(new Error('API error 429: slow down'))).toBe('TOO_MANY')
    expect(purchaseProblem(new Error('fetch failed'))).toBe('UNKNOWN')
  })
})

describe('a purchase that did not stay', () => {
  const { back } = messagesFor('en').purchase

  it('says why and that the whole amount goes back', () => {
    const { title, body } = returnedWords('COUNTRY', back)
    expect(title).toBe('Your money is on its way back')
    expect(body).toBe(`${back.reasons.COUNTRY} ${back.whole}`)
  })

  it('never calls returned the money the bank is still deciding about', () => {
    expect(returnedWords('DISPUTED', back)).toEqual({ title: back.disputed, body: back.disputedBody })
  })
})

describe('the countries', () => {
  it('come by their name in the language of the page, each once', () => {
    const pt = countries('pt')
    expect(pt.find(({ code }) => code === 'DE')?.name).toBe('Alemanha')
    expect(countries('en').find(({ code }) => code === 'DE')?.name).toBe('Germany')
    expect(new Set(pt.map(({ code }) => code)).size).toBe(pt.length)
    // "África do Sul" comes with the A's.
    expect(pt.findIndex(({ code }) => code === 'ZA')).toBeLessThan(pt.findIndex(({ code }) => code === 'BE'))
  })
})
