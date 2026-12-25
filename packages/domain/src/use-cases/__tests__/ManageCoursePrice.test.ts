import { beforeEach, describe, expect, it } from 'vitest'
import type { CoursePrice } from '../../entities/CoursePrice'
import type { PresaleTally } from '../../entities/CoursePurchase'
import type { ICourseOfferRepository } from '../../repositories/ICourseOfferRepository'
import type { ICoursePurchaseRepository } from '../../repositories/ICoursePurchaseRepository'
import { CourseNotFoundError } from '../ManageCourseAccess'
import { CallOffPresale, CoursePriceInvalidError, EditCoursePrice, NoPresaleToCallOffError, PresaleBeingReturnedError, PresaleChangedError, PresaleOwedError } from '../ManageCoursePrice'

const COURSE = 'siciliana'
const INPUT = { amount: 2000, presaleAmount: 1000, presaleEndsOn: '2027-01-31', arrivesOn: '2027-03-15' }
const now = new Date('2027-01-10T12:00:00Z')

describe('the price of a course', () => {
  let prices: Map<string, CoursePrice>
  let kept: PresaleTally
  let beingReturned: number
  let edit: EditCoursePrice
  let callOff: CallOffPresale

  beforeEach(() => {
    prices = new Map()
    kept = { count: 0, total: 0 }
    beingReturned = 0
    const priceRepo = {
      find: async (course: string) => prices.get(course) ?? null,
      isSellable: async () => true,
      save: async (price: CoursePrice) => void prices.set(price.course, price),
      remove: async (course: string) => void prices.delete(course),
    }
    const purchases = {
      tallyPresale: async () => kept,
      countPresaleBeingReturned: async () => beingReturned,
      callOffPresale: async (course: string, agreed: PresaleTally, at: Date) => {
        if (agreed.count !== kept.count || agreed.total !== kept.total) return false
        prices.set(course, { ...prices.get(course)!, calledOffAt: at })
        beingReturned = kept.count
        kept = { count: 0, total: 0 }
        return true
      },
    } as unknown as ICoursePurchaseRepository
    const offers = { courseExists: async (course: string) => course === COURSE } as unknown as ICourseOfferRepository
    edit = new EditCoursePrice(priceRepo, purchases, offers, () => now)
    callOff = new CallOffPresale(priceRepo, purchases, () => now)
  })

  it('is kept, changed and taken away', async () => {
    await edit.execute(COURSE, INPUT)
    expect(prices.get(COURSE)).toEqual({ course: COURSE, currency: 'USD', ...INPUT, calledOffAt: null })
    await edit.execute(COURSE, { amount: 3000, presaleAmount: null, presaleEndsOn: null, arrivesOn: null })
    expect(prices.get(COURSE)).toMatchObject({ amount: 3000, arrivesOn: null })
    expect(await edit.execute(COURSE, null)).toBeNull()
    expect(prices.size).toBe(0)
  })

  it('refuses a price that makes no sense, or of no course', async () => {
    await expect(edit.execute(COURSE, { ...INPUT, amount: 0 })).rejects.toThrow(CoursePriceInvalidError)
    await expect(edit.execute('nenhum', INPUT)).rejects.toThrow(CourseNotFoundError)
    expect(prices.size).toBe(0)
  })

  it('is not taken away while buyers of the presale wait for the course', async () => {
    await edit.execute(COURSE, INPUT)
    kept = { count: 2, total: 2000 }
    await expect(edit.execute(COURSE, null)).rejects.toThrow(PresaleOwedError)
  })

  it('a presale is called off once, for the purchases the administrator saw', async () => {
    await expect(callOff.execute(COURSE, kept)).rejects.toThrow(NoPresaleToCallOffError)
    await edit.execute(COURSE, INPUT)
    kept = { count: 3, total: 3000 }
    await expect(callOff.execute(COURSE, { count: 2, total: 2000 })).rejects.toThrow(PresaleChangedError)
    expect(prices.get(COURSE)?.calledOffAt).toBeNull()

    await callOff.execute(COURSE, { count: 3, total: 3000 })
    expect(prices.get(COURSE)?.calledOffAt).toEqual(now)
    await callOff.execute(COURSE, { count: 3, total: 3000 })
  })

  it('sells again only after all the money of the old presale left', async () => {
    await edit.execute(COURSE, INPUT)
    kept = { count: 1, total: 1000 }
    await callOff.execute(COURSE, kept)
    await expect(edit.execute(COURSE, INPUT)).rejects.toThrow(PresaleBeingReturnedError)
    beingReturned = 0
    await edit.execute(COURSE, INPUT)
    expect(prices.get(COURSE)?.calledOffAt).toBeNull()
  })
})
