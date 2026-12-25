import { deliversPresale, priceProblem, type CoursePrice, type CoursePriceInput, type PriceProblem } from '../entities/CoursePrice'
import type { PresaleTally } from '../entities/CoursePurchase'
import type { ICourseOfferRepository } from '../repositories/ICourseOfferRepository'
import type { ICoursePriceRepository } from '../repositories/ICoursePriceRepository'
import type { ICoursePurchaseRepository } from '../repositories/ICoursePurchaseRepository'
import { CourseNotFoundError } from './ManageCourseAccess'

export class CoursePriceInvalidError extends Error {
  constructor(readonly problem: PriceProblem) {
    super(`Preço recusado: ${problem}`)
    this.name = 'CoursePriceInvalidError'
  }
}

// Buyers of the presale still wait for the course: without a price nothing would say when it arrives,
// nor could their money be returned together.
export class PresaleOwedError extends Error {
  constructor() {
    super('Há compras da pré-venda esperando este curso.')
    this.name = 'PresaleOwedError'
  }
}

// The presale was called off and some of the money has not left yet.
export class PresaleBeingReturnedError extends Error {
  constructor() {
    super('A pré-venda deste curso ainda está sendo devolvida.')
    this.name = 'PresaleBeingReturnedError'
  }
}

// Without the day, the course counts as made and its presale can no longer be returned. That is not
// taken from an empty field: the administrator has to say so.
export class PresaleDeliveryUnconfirmedError extends Error {
  constructor() {
    super('Sem o dia, o curso conta como entregue a quem comprou na pré-venda.')
    this.name = 'PresaleDeliveryUnconfirmedError'
  }
}

// What the house charges for a course. `null` stops selling it.
export class EditCoursePrice {
  constructor(
    private readonly prices: ICoursePriceRepository,
    private readonly purchases: ICoursePurchaseRepository,
    private readonly offers: ICourseOfferRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // `delivered`: the administrator confirms that the course of the presale is made.
  async execute(course: string, input: CoursePriceInput | null, { delivered = false }: { delivered?: boolean } = {}): Promise<CoursePrice | null> {
    if (!(await this.offers.courseExists(course))) throw new CourseNotFoundError(course)
    const problem = input && priceProblem(input, this.now())
    if (problem) throw new CoursePriceInvalidError(problem)
    const current = await this.prices.find(course)
    if (current?.calledOffAt && (await this.purchases.countPresaleBeingReturned(course)) > 0) throw new PresaleBeingReturnedError()

    const isOwed = async () => !!current?.arrivesOn && (await this.purchases.tallyPresale(course)).count > 0

    if (!input) {
      if (await isOwed()) throw new PresaleOwedError()
      await this.prices.remove(course)
      return null
    }
    const { amount, presaleAmount, presaleEndsOn, arrivesOn } = input
    const price: CoursePrice = { course, currency: 'USD', amount, presaleAmount, presaleEndsOn, arrivesOn, calledOffAt: null }
    if (!arrivesOn && !delivered && (await isOwed())) throw new PresaleDeliveryUnconfirmedError()
    await this.prices.save(price, deliversPresale(current, price) ? this.now() : null)
    return price
  }
}

export class NoPresaleToCallOffError extends Error {
  constructor() {
    super('Este curso não tem pré-venda para devolver.')
    this.name = 'NoPresaleToCallOffError'
  }
}

// What the administrator agreed to is no longer what would be returned.
export class PresaleChangedError extends Error {
  constructor() {
    super('A pré-venda mudou desde que a página abriu.')
    this.name = 'PresaleChangedError'
  }
}

// The course will not be made: nothing else is sold and every purchase that waits for it asks for its
// money back. Whoever bought in a presale already delivered keeps the course. The money itself leaves one
// by one (ReturnMoney). Run again, it finds nothing to mark.
export class CallOffPresale {
  constructor(
    private readonly prices: ICoursePriceRepository,
    private readonly purchases: ICoursePurchaseRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(course: string, agreed: PresaleTally): Promise<void> {
    const price = await this.prices.find(course)
    if (price?.calledOffAt) return
    if (!price?.arrivesOn) throw new NoPresaleToCallOffError()
    if (!(await this.purchases.callOffPresale(course, agreed, this.now()))) throw new PresaleChangedError()
  }
}
