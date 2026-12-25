import { describe, expect, it } from 'vitest'
import { CLOSED_COUNTRIES, countryProblem, dayIsOver, priceNow, type CoursePrice } from '../CoursePrice'

const PRICE: CoursePrice = { course: 'siciliana', currency: 'USD', amount: 2000, presaleAmount: 1000, presaleEndsOn: '2027-01-31', arrivesOn: '2027-03-15', calledOffAt: null }
const at = (iso: string) => new Date(iso)

describe('the price of a course', () => {
  it('is the lower one until the presale ends, and says what comes after', () => {
    expect(priceNow(PRICE, at('2027-01-10T12:00:00Z'))).toEqual({ currency: 'USD', amount: 1000, laterAmount: 2000, presaleEndsOn: '2027-01-31', arrivesOn: '2027-03-15' })
  })

  it('holds the last day until it is over everywhere on Earth', () => {
    expect(dayIsOver('2027-01-31', at('2027-02-01T11:59:00Z'))).toBe(false)
    expect(priceNow(PRICE, at('2027-02-01T11:59:00Z'))?.amount).toBe(1000)
    expect(priceNow(PRICE, at('2027-02-01T12:00:00Z'))).toEqual({ currency: 'USD', amount: 2000, laterAmount: null, presaleEndsOn: null, arrivesOn: '2027-03-15' })
  })

  it('stops selling a course that did not arrive by the day promised, and sells it again once it is ready', () => {
    const late = at('2027-03-20T00:00:00Z')
    expect(priceNow(PRICE, late)).toBeNull()
    expect(priceNow({ ...PRICE, arrivesOn: null }, late)).toMatchObject({ amount: 2000, arrivesOn: null })
  })

  it('sells nothing without a price or once the presale was called off', () => {
    expect(priceNow(null, at('2027-01-10T12:00:00Z'))).toBeNull()
    expect(priceNow({ ...PRICE, calledOffAt: at('2027-01-09T00:00:00Z') }, at('2027-01-10T12:00:00Z'))).toBeNull()
  })
})

describe('where the house sells', () => {
  it.each(['DE', 'PT', 'GB'])('not to %s for now', (country) => expect(countryProblem(country, 'USD', CLOSED_COUNTRIES)).toBe('CLOSED'))
  it.each(['US', 'IN', 'CH', 'MX'])('to %s', (country) => expect(countryProblem(country, 'USD', CLOSED_COUNTRIES)).toBeNull())
  it('a Brazilian card cannot pay in dollars, whatever the list says', () => expect(countryProblem('BR', 'USD', [])).toBe('CARD'))
  it('follows the list it is given', () => expect(countryProblem('DE', 'USD', ['US'])).toBeNull())
  it('lists the 27 of the European Union and the United Kingdom', () => expect(new Set(CLOSED_COUNTRIES).size).toBe(28))
})
