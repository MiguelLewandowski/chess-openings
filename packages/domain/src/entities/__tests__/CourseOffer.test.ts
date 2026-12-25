import { describe, expect, it } from 'vitest'
import { missingOfferField, missingToSell } from '../CourseOffer'

const author = { name: 'Professor Exemplo', photo: null, bio: null, links: [] }
const whole = { author, buyUrl: 'https://loja.exemplo.com/curso', priceText: 'R$ 10' }

describe('missingToSell', () => {
  it('names what a paid course lacks, the address first', () => {
    expect(missingToSell('PAID', null)).toEqual(['buyUrl', 'priceText', 'author'])
    expect(missingToSell('PAID', { ...whole, priceText: null })).toEqual(['priceText'])
    expect(missingToSell('PAID', { ...whole, buyUrl: null, author: null })).toEqual(['buyUrl', 'author'])
  })

  it('lacks nothing when the course is complete, or free', () => {
    expect(missingToSell('PAID', whole)).toEqual([])
    expect(missingToSell('FREE', null)).toEqual([])
    expect(missingToSell('PAID', null, true)).toEqual(['author'])
  })
})

describe('missingOfferField', () => {
  it('points at the one field that keeps the rest from showing', () => {
    expect(missingOfferField({ priceText: 'R$ 10' })).toBe('buyUrl')
    expect(missingOfferField({ authorBio: 'Ensina xadrez.', buyUrl: ' ' })).toBe('authorName')
    expect(missingOfferField({ authorLinks: ['https://exemplo.com'] })).toBe('authorName')
  })

  it('has nothing to say about blanks alone', () => {
    expect(missingOfferField({ authorName: ' ', authorPhoto: '', authorLinks: [''], priceText: ' ' })).toBeNull()
    expect(missingOfferField({ buyUrl: 'https://loja.exemplo.com/curso', authorName: 'Professor Exemplo', authorBio: 'x', priceText: 'R$ 10' })).toBeNull()
  })
})
