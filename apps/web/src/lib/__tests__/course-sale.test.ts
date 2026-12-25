import { describe, expect, it } from 'vitest'
import type { CourseOffer, OpeningDetail, PriceNow } from '@chess-openings/domain'
import { messagesFor } from '@/i18n/messages'
import { courseSale, presaleTerms, saleInShort, saleSteps } from '../course-sale'

const en = messagesFor('en')
const author = { name: 'Example Teacher', photo: null, bio: null, links: [] }
const elsewhere: CourseOffer = { author, buyUrl: 'https://shop.example.com/course', priceText: 'US$ 9' }
const ready: PriceNow = { currency: 'USD', amount: 3000, laterAmount: null, presaleEndsOn: null, arrivesOn: null }
const presale: PriceNow = { currency: 'USD', amount: 2000, laterAmount: 3000, presaleEndsOn: '2027-01-31', arrivesOn: '2027-03-15' }

const sale = (offer: CourseOffer | null, price: PriceNow | null, family: string | null = null) =>
  courseSale({ slug: 'example', family, offer, price } as OpeningDetail, 'curso', 'en')

describe('where a course is bought', () => {
  it('is the page of the house when it has a price here, even if the author sells it too', () => {
    expect(sale(elsewhere, ready)).toEqual({ href: '/comprar/example', price: '$30', here: ready })
    expect(sale(null, ready, 'family')?.href).toBe('/comprar/family')
  })

  it('is the site of the author otherwise, with the price they wrote', () => {
    const found = sale(elsewhere, null)
    expect(found).toMatchObject({ price: 'US$ 9', here: null })
    expect(found?.href).toMatch(/^https:\/\/shop\.example\.com\/course\?/)
  })

  it('is nowhere without either', () => {
    expect(sale(null, null)).toBeNull()
    expect(sale({ ...elsewhere, buyUrl: null }, null)).toBeNull()
    // An API that does not send the price yet (older deploy).
    expect(courseSale({ slug: 'example', family: null, offer: null } as unknown as OpeningDetail, 'curso', 'en')).toBeNull()
  })
})

describe('what is read before paying', () => {
  it('a presale says when the course arrives, what happens if it is not made and until when the price holds', () => {
    expect(presaleTerms(presale, 'en', en.purchase.presale)).toEqual([
      'The course is still being made. It arrives on March 15, 2027.',
      'If it is not made, you get all your money back.',
      'This price is good until January 31, 2027. After that, $30.',
    ])
  })

  it('the first two stay once the lower price is over, and a course that is ready has none', () => {
    expect(presaleTerms({ ...presale, laterAmount: null, presaleEndsOn: null }, 'en', en.purchase.presale)).toHaveLength(2)
    expect(presaleTerms(ready, 'en', en.purchase.presale)).toEqual([])
  })

  it('the slip and the end of a lesson never promise at once a course still being made', () => {
    const here = { href: '', price: '$20', here: presale }
    expect(saleSteps(here, author.name, 'en', en).join(' ')).not.toContain('right away')
    expect(saleInShort(here, author.name, 'en', en)).toContain('March 15, 2027')
    expect(saleSteps({ ...here, here: ready }, author.name, 'en', en)).toEqual(["You pay by card, on Stripe's page.", 'The course opens right away, in your account.'])
  })

  it('a course of the author keeps the way of the code', () => {
    const there = { href: '', price: null, here: null }
    expect(saleSteps(there, author.name, 'en', en)[0]).toBe('You pay on the site of Example Teacher.')
    expect(saleInShort(there, null, 'en', en)).toBe(en.access.invite.howElsewhere)
  })
})
