import type { CourseOffer } from '../read-models/opening.read-model'
import type { AccessMode } from './CourseAccess'

// What the admin filled in; a field left blank is not shown.
export interface CourseOfferInput {
  authorName?: string
  authorPhoto?: string
  authorBio?: string
  authorLinks?: string[]
  buyUrl?: string
  priceText?: string
}

// The empty field that keeps something else from showing: a photo, a text or a link without the
// author's name; a price without the address to buy.
export type MissingOfferField = 'authorName' | 'buyUrl'

const blank = (text?: string): boolean => !text?.trim()

export function missingOfferField(input: CourseOfferInput): MissingOfferField | null {
  const aboutAuthor = [input.authorPhoto, input.authorBio, ...(input.authorLinks ?? [])]
  if (blank(input.authorName) && !aboutAuthor.every(blank)) return 'authorName'
  if (blank(input.buyUrl) && !blank(input.priceText)) return 'buyUrl'
  return null
}

export type MissingToSell = 'buyUrl' | 'priceText' | 'author'

// What a paid course still lacks to be sold, in the order it hurts: without the address nobody can
// buy it. A free course sells nothing, and one sold by the house needs no shop.
export function missingToSell(mode: AccessMode, offer: CourseOffer | null, soldHere = false): MissingToSell[] {
  if (mode === 'FREE') return []
  return (['buyUrl', 'priceText', 'author'] as const).filter((field) => !offer?.[field] && !(soldHere && field !== 'author'))
}
