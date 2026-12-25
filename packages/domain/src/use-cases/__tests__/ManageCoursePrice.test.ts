import { beforeEach, describe, expect, it } from 'vitest'
import type { CoursePrice } from '../../entities/CoursePrice'
import { awaitsCourse, tallyOf, type CoursePurchase, type PresaleTally } from '../../entities/CoursePurchase'
import type { ICourseOfferRepository } from '../../repositories/ICourseOfferRepository'
import type { ICoursePurchaseRepository } from '../../repositories/ICoursePurchaseRepository'
import { CourseNotFoundError } from '../ManageCourseAccess'
import {
  CallOffPresale,
  CoursePriceInvalidError,
  EditCoursePrice,
  NoPresaleToCallOffError,
  PresaleBeingReturnedError,
  PresaleChangedError,
  PresaleDeliveryUnconfirmedError,
  PresaleOwedError,
} from '../ManageCoursePrice'

const COURSE = 'siciliana'
const INPUT = { amount: 2000, presaleAmount: 1000, presaleEndsOn: '2027-01-31', arrivesOn: '2027-03-15' }
const READY = { amount: 2000, presaleAmount: null, presaleEndsOn: null, arrivesOn: null }
const now = new Date('2027-01-10T12:00:00Z')

type Row = Pick<CoursePurchase, 'amount' | 'presale' | 'deliveredAt' | 'disputed' | 'returnReason'>

describe('the price of a course', () => {
  let prices: Map<string, CoursePrice>
  let rows: Map<string, Row>
  let beingReturned: number
  let edit: EditCoursePrice
  let callOff: CallOffPresale

  beforeEach(() => {
    prices = new Map()
    rows = new Map()
    beingReturned = 0
    const priceRepo = {
      find: async (course: string) => prices.get(course) ?? null,
      isSellable: async () => true,
      save: async (price: CoursePrice, deliveredAt: Date | null) => {
        prices.set(price.course, price)
        if (deliveredAt) for (const row of rows.values()) row.deliveredAt ??= row.presale ? deliveredAt : null
      },
      remove: async (course: string) => void prices.delete(course),
    }
    const purchases = {
      tallyPresale: async () => waiting(),
      countPresaleBeingReturned: async () => beingReturned,
      callOffPresale: async (course: string, agreed: PresaleTally, at: Date) => {
        const { count, total } = waiting()
        if (agreed.count !== count || agreed.total !== total) return false
        prices.set(course, { ...prices.get(course)!, calledOffAt: at })
        beingReturned = count
        for (const row of rows.values()) if (awaitsCourse(row)) row.returnReason = 'PRESALE'
        return true
      },
    } as unknown as ICoursePurchaseRepository
    const offers = { courseExists: async (course: string) => course === COURSE } as unknown as ICourseOfferRepository
    edit = new EditCoursePrice(priceRepo, purchases, offers, () => now)
    callOff = new CallOffPresale(priceRepo, purchases, () => now)
  })

  const waiting = (): PresaleTally => tallyOf([...rows.values()].filter(awaitsCourse))
  const buy = (id: string, over: Partial<Row> = {}) => rows.set(id, { amount: 1000, presale: true, deliveredAt: null, disputed: false, returnReason: null, ...over })
  const returned = () => [...rows].filter(([, { returnReason }]) => returnReason === 'PRESALE').map(([id]) => id)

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
    buy('ana')
    await expect(edit.execute(COURSE, null)).rejects.toThrow(PresaleOwedError)
  })

  it('the day is only cleared, with buyers waiting, when the administrator says the course is made', async () => {
    await edit.execute(COURSE, INPUT)
    await edit.execute(COURSE, READY)
    await edit.execute(COURSE, INPUT)
    buy('ana')
    await expect(edit.execute(COURSE, READY)).rejects.toThrow(PresaleDeliveryUnconfirmedError)
    expect(prices.get(COURSE)?.arrivesOn).toBe(INPUT.arrivesOn)
    expect(waiting().count).toBe(1)
    await edit.execute(COURSE, READY, { delivered: true })
    expect(waiting().count).toBe(0)
    await edit.execute(COURSE, null)
  })

  it('calling off a second presale returns only what was bought in it', async () => {
    await edit.execute(COURSE, INPUT)
    buy('ana')
    buy('disputed', { disputed: true })
    buy('returned', { returnReason: 'BY_HAND' })
    await edit.execute(COURSE, READY, { delivered: true })

    await edit.execute(COURSE, INPUT)
    // The bank decided it for the house meanwhile.
    rows.get('disputed')!.disputed = false
    expect(waiting()).toEqual({ count: 0, total: 0 })
    buy('bia', { amount: 1500 })
    buy('caio')
    // Moving the day is the same presale.
    await edit.execute(COURSE, { ...INPUT, arrivesOn: '2027-04-15' })
    expect(waiting()).toEqual({ count: 2, total: 2500 })
    await callOff.execute(COURSE, { count: 2, total: 2500 })
    expect(returned()).toEqual(['bia', 'caio'])
  })

  it('a presale opened after one was called off starts from nothing, and is returned whole', async () => {
    await edit.execute(COURSE, INPUT)
    await callOff.execute(COURSE, waiting())
    // Paid on a page opened before, once the price is back.
    beingReturned = 0
    await edit.execute(COURSE, INPUT)
    buy('late')
    await edit.execute(COURSE, INPUT)
    await callOff.execute(COURSE, { count: 1, total: 1000 })
    expect(returned()).toEqual(['late'])
  })

  it('does not count as delivered what was bought before the price was taken away', async () => {
    await edit.execute(COURSE, INPUT)
    buy('disputed', { disputed: true })
    await callOff.execute(COURSE, waiting())
    beingReturned = 0
    await edit.execute(COURSE, null)
    await edit.execute(COURSE, INPUT)
    expect(rows.get('disputed')?.deliveredAt).toBeNull()
  })

  it('a course sold as ready before its presale owes nothing to those buyers', async () => {
    buy('unmarked')
    await edit.execute(COURSE, READY)
    await edit.execute(COURSE, INPUT)
    expect(waiting().count).toBe(0)
  })

  it('a presale is called off once, for the purchases the administrator saw', async () => {
    await expect(callOff.execute(COURSE, waiting())).rejects.toThrow(NoPresaleToCallOffError)
    await edit.execute(COURSE, INPUT)
    for (const id of ['ana', 'bia', 'caio']) buy(id)
    await expect(callOff.execute(COURSE, { count: 2, total: 2000 })).rejects.toThrow(PresaleChangedError)
    expect(prices.get(COURSE)?.calledOffAt).toBeNull()

    await callOff.execute(COURSE, { count: 3, total: 3000 })
    expect(prices.get(COURSE)?.calledOffAt).toEqual(now)
    await callOff.execute(COURSE, { count: 3, total: 3000 })
  })

  it('sells again only after all the money of the old presale left', async () => {
    await edit.execute(COURSE, INPUT)
    buy('ana')
    await callOff.execute(COURSE, waiting())
    await expect(edit.execute(COURSE, INPUT)).rejects.toThrow(PresaleBeingReturnedError)
    beingReturned = 0
    await edit.execute(COURSE, INPUT)
    expect(prices.get(COURSE)?.calledOffAt).toBeNull()
  })
})
