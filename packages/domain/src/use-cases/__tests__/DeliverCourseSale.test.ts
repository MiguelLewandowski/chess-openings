import { beforeEach, describe, expect, it } from 'vitest'
import type { CourseSale, SaleKey, SaleNotice } from '../../entities/CourseSale'
import type { ICourseSaleRepository } from '../../repositories/ICourseSaleRepository'
import type { MailMessage } from '../../services/IMailer'
import { CourseNotFoundError } from '../ManageCourseAccess'
import { LinkSoldProduct, RecordSale, SaleNotDeliverableError, SaleNotFoundError, SendCourseCode } from '../DeliverCourseSale'

const KEY: SaleKey = { platform: 'HOTMART', orderId: 'HP1', productId: '77' }
const APPROVED: SaleNotice = { ...KEY, status: 'APPROVED', email: 'comprador@example.com' }
const REVERSED: SaleNotice = { ...KEY, status: 'REVERSED', email: 'comprador@example.com' }
const NOW = new Date('2026-12-24T12:00:00Z')

const idOf = ({ platform, orderId, productId }: SaleKey) => [platform, orderId, productId].join('/')

class FakeSales implements ICourseSaleRepository {
  products = new Map([['77', 'siciliana']])
  sales = new Map<string, CourseSale>()

  findCourseOf = async (_: string, productId: string) => this.products.get(productId) ?? null
  linkProduct = async (_: string, productId: string, course: string) => void this.products.set(productId, course)
  find = async (key: SaleKey) => this.sales.get(idOf(key)) ?? null
  findWithoutCode = async (_: string, productId: string) => [...this.sales.values()].filter((s) => s.productId === productId && !s.code && s.status === 'APPROVED')
  change = async (key: SaleKey, decide: (current: CourseSale | null) => CourseSale) => {
    const next = decide(this.sales.get(idOf(key)) ?? null)
    this.sales.set(idOf(key), next)
    return next
  }
  setDelivery = async (key: SaleKey, email: string, emailedAt: Date) => {
    const sale = this.sales.get(idOf(key))
    if (sale) this.sales.set(idOf(key), { ...sale, email, emailedAt })
  }
  courseTitle = async (course: string) => (course === 'siciliana' ? { name: 'Defesa <Siciliana>', language: 'pt' as const } : null)
}

describe('sales of a course', () => {
  let sales: FakeSales
  let record: RecordSale
  let link: LinkSoldProduct
  let send: SendCourseCode
  let outbox: MailMessage[]

  beforeEach(() => {
    sales = new FakeSales()
    let byte = 0
    const randomBytes = (size: number) => Uint8Array.from({ length: size }, () => byte++ % 200)
    record = new RecordSale(sales, randomBytes)
    link = new LinkSoldProduct(sales, randomBytes)
    outbox = []
    send = new SendCourseCode(sales, { send: async (mail) => void outbox.push(mail) }, () => NOW)
  })

  it('an approved sale gets one code, however many times the notice comes', async () => {
    const first = await record.execute(APPROVED)
    expect(first).toMatchObject({ course: 'siciliana', status: 'APPROVED', email: 'comprador@example.com', code: expect.stringMatching(/^\w{4}-\w{4}-\w{4}$/) })
    expect((await record.execute(APPROVED)).code).toBe(first.code)
  })

  it('a refund reverses the sale and forgets the e-mail', async () => {
    const { code } = await record.execute(APPROVED)
    expect(await record.execute(REVERSED)).toMatchObject({ status: 'REVERSED', code, email: null })
  })

  it('an approval that arrives after the refund opens nothing', async () => {
    await record.execute(REVERSED)
    expect(await record.execute(APPROVED)).toMatchObject({ status: 'REVERSED', code: null, email: null })
  })

  it('a refunded order stays refunded when the approval is sent again', async () => {
    await record.execute(APPROVED)
    await record.execute(REVERSED)
    expect((await record.execute(APPROVED)).status).toBe('REVERSED')
  })

  it("of a product without a course, keeps the order and not the buyer's e-mail", async () => {
    sales.products.clear()
    expect(await record.execute(APPROVED)).toMatchObject({ course: null, code: null, email: null })
  })

  it('linking the product later gives the waiting sales their code, and the notice sent again brings the e-mail', async () => {
    sales.products.clear()
    await record.execute(APPROVED)
    expect(await link.execute({ platform: 'HOTMART', productId: '77', course: 'siciliana' })).toBe(1)
    const linked = await sales.find(KEY)
    expect(linked).toMatchObject({ course: 'siciliana', email: null, code: expect.any(String) })
    expect(await record.execute(APPROVED)).toMatchObject({ code: linked?.code, email: 'comprador@example.com' })
    expect(await link.execute({ platform: 'HOTMART', productId: '77', course: 'siciliana' })).toBe(0)
  })

  it('refuses to link a product to a course that does not exist', async () => {
    await expect(link.execute({ platform: 'KIWIFY', productId: '9', course: 'nenhum' })).rejects.toThrow(CourseNotFoundError)
    expect(sales.products.has('9')).toBe(false)
  })

  it('sends the link that opens the course, and says when', async () => {
    const { code } = await record.execute(APPROVED)
    await send.execute({ key: KEY, webOrigin: 'https://casa.example/' })
    expect(outbox).toHaveLength(1)
    expect(outbox[0]).toMatchObject({ to: 'comprador@example.com', subject: 'Seu curso está pronto: Defesa <Siciliana>' })
    expect(outbox[0].text).toContain(`https://casa.example/resgatar/${code}`)
    expect(outbox[0].html).toContain('Defesa &lt;Siciliana&gt;')
    expect((await sales.find(KEY))?.emailedAt).toEqual(NOW)
  })

  it('sends to another address when the buyer typed theirs wrong, and keeps the new one', async () => {
    await record.execute(APPROVED)
    await send.execute({ key: KEY, webOrigin: 'https://casa.example', email: 'certo@example.com' })
    expect(outbox[0].to).toBe('certo@example.com')
    expect((await sales.find(KEY))?.email).toBe('certo@example.com')
  })

  it('sends nothing for a reversed sale, one without an e-mail or one that does not exist', async () => {
    await expect(send.execute({ key: KEY, webOrigin: '' })).rejects.toThrow(SaleNotFoundError)
    await record.execute({ ...APPROVED, email: null })
    await expect(send.execute({ key: KEY, webOrigin: '' })).rejects.toThrow(SaleNotDeliverableError)
    await record.execute(REVERSED)
    await expect(send.execute({ key: KEY, webOrigin: '', email: 'outro@example.com' })).rejects.toThrow(SaleNotDeliverableError)
    expect(outbox).toHaveLength(0)
  })
})
