import { missingOfferField, type CourseOfferInput } from '../entities/CourseOffer'
import type { CourseOffer } from '../read-models/opening.read-model'
import type { ICourseOfferRepository } from '../repositories/ICourseOfferRepository'
import { CourseNotFoundError } from './ManageCourseAccess'

export class OfferWithoutNameError extends Error {
  constructor() {
    super('Preencha o nome do autor para mostrar a foto, o texto ou os links.')
    this.name = 'OfferWithoutNameError'
  }
}

export class PriceWithoutAddressError extends Error {
  constructor() {
    super('Preencha o endereço de compra para mostrar o preço.')
    this.name = 'PriceWithoutAddressError'
  }
}

const filled = (text?: string): string | null => text?.trim() || null

// Who wrote a course and where it is sold. Kept by course, apart from the lessons, so importing the
// course again never touches it.
export class EditCourseOffer {
  constructor(private readonly offers: ICourseOfferRepository) {}

  async execute(course: string, input: CourseOfferInput): Promise<CourseOffer> {
    const [name, photo, bio, buyUrl, priceText] = [input.authorName, input.authorPhoto, input.authorBio, input.buyUrl, input.priceText].map(filled)
    const links = (input.authorLinks ?? []).map((link) => link.trim()).filter(Boolean)
    const missing = missingOfferField(input)
    if (missing === 'authorName') throw new OfferWithoutNameError()
    if (missing === 'buyUrl') throw new PriceWithoutAddressError()
    if (!(await this.offers.courseExists(course))) throw new CourseNotFoundError(course)

    const offer: CourseOffer = { author: name ? { name, photo, bio, links } : null, buyUrl, priceText }
    await this.offers.save(course, offer)
    return offer
  }
}
