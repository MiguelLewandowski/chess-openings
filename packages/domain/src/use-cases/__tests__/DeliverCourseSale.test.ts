import { beforeEach, describe, expect, it } from 'vitest'
import type { CourseSale, SaleKey, SaleNotice } from '../../entities/CourseSale'
import type { ICourseSaleRepository } from '../../repositories/ICourseSaleRepository'
import type { MailMessage } from '../../services/IMailer'
import { CONTACT_EMAIL } from '../../entities/PreviewNote'
import type { SaleAlertReason } from '../../entities/SaleAlert'
import { CourseNotFoundError } from '../ManageCourseAccess'
import { LinkSoldProduct, RecordSale, SaleNotDeliverableError, SaleNotFoundError, SendCourseCode, SettleSale, WarnUnreadableNotice } from '../DeliverCourseSale'

const KEY: SaleKey = { platform: 'HOTMART', orderId: 'HP1', productId: '77' }
const APPROVED: SaleNotice = { ...KEY, status: 'APPROVED', email: 'comprador@example.com' }
const REVERSED: SaleNotice = { ...KEY, status: 'REVERSED', email: 'comprador@example.com' }
const NOW = new Date('2026-12-24T12:00:00Z')

const idOf = ({ platform, orderId, productId }: SaleKey) => [platform, orderId, productId].join('/')

class FakeSales implements ICourseSaleRepository {
  products = new Map([['77', 'siciliana']])
  sales = new Map<string, CourseSale>()
  turns = new Map<string, Date>()
  told = new Set<string>()

  findCourseOf = async (_: string, productId: string) => this.products.get(productId) ?? null
  linkProduct = async (_: string, productId: string, course: string) => void this.products.set(productId, course)
  find = async (key: SaleKey) => this.sales.get(idOf(key)) ?? null
  opened = false
  isOpened = async () => this.opened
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
  claimDelivery = async (key: SaleKey, now: Date, staleBefore: Date) => {
    const turn = this.turns.get(idOf(key))
    if (this.sales.get(idOf(key))?.emailedAt || (turn && turn >= staleBefore)) return false
    this.turns.set(idOf(key), now)
    return true
  }
  releaseDelivery = async (key: SaleKey) => void this.turns.delete(idOf(key))
  claimAlert = async (key: SaleKey, reason: SaleAlertReason) => !this.told.has(idOf(key) + reason) && !!this.told.add(idOf(key) + reason)
  releaseAlert = async (key: SaleKey, reason: SaleAlertReason) => void this.told.delete(idOf(key) + reason)
  findUnsettled = async () => [...this.sales.values()]
  bought: Awaited<ReturnType<ICourseSaleRepository['boughtHere']>> = null
  boughtHere = async () => this.bought
  arrivesOn: string | null = null
  courseTitle = async (course: string) => (course === 'siciliana' ? { name: 'Defesa <Siciliana>', language: 'pt' as const, arrivesOn: this.arrivesOn } : null)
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

  it("of a product without a course, the buyer's e-mail waits for the link", async () => {
    sales.products.clear()
    expect(await record.execute(APPROVED)).toMatchObject({ course: null, code: null, email: 'comprador@example.com' })
  })

  it('linking the product later gives the waiting sales their code', async () => {
    sales.products.clear()
    await record.execute(APPROVED)
    expect(await link.execute({ platform: 'HOTMART', productId: '77', course: 'siciliana' })).toMatchObject([KEY])
    expect(await sales.find(KEY)).toMatchObject({ course: 'siciliana', email: 'comprador@example.com', code: expect.any(String) })
    expect(await link.execute({ platform: 'HOTMART', productId: '77', course: 'siciliana' })).toEqual([])
  })

  it('a later notice brings a missing e-mail, but not one forgotten after the code left', async () => {
    await record.execute({ ...APPROVED, email: null })
    expect((await record.execute(APPROVED)).email).toBe('comprador@example.com')
    sales.sales.set(idOf(KEY), { ...(await sales.find(KEY))!, email: null, emailedAt: NOW })
    expect((await record.execute(APPROVED)).email).toBeNull()
  })

  it('refuses to link a product to a course that does not exist', async () => {
    await expect(link.execute({ platform: 'KIWIFY', productId: '9', course: 'nenhum' })).rejects.toThrow(CourseNotFoundError)
    expect(sales.products.has('9')).toBe(false)
  })

  it('sold by the house, the product is the course itself; a presale says the day and the promise', async () => {
    const key: SaleKey = { platform: 'STRIPE', orderId: 'pi_1', productId: 'siciliana' }
    expect(await record.execute({ ...key, status: 'APPROVED', email: 'comprador@example.com' })).toMatchObject({ course: 'siciliana', code: expect.any(String) })
    sales.arrivesOn = '2027-03-15'
    await send.execute({ key, webOrigin: 'https://casa.example' })
    expect(outbox[0].subject).toBe('Sua compra está garantida: Defesa <Siciliana>')
    expect(outbox[0].text).toContain('chega até 15 de março de 2027. Se ele não for feito, seu dinheiro volta.')
    expect(outbox[0].text).toContain(`Dúvidas sobre o pagamento: ${CONTACT_EMAIL}.`)
  })

  it.each([
    ['en', 'Your purchase is confirmed: Defesa <Siciliana>', 'https://casa.example/en/resgatar/'],
    ['es', 'Tu compra está confirmada: Defesa <Siciliana>', 'https://casa.example/es/resgatar/'],
    ['pt', 'Sua compra está garantida: Defesa <Siciliana>', 'https://casa.example/resgatar/'],
  ] as const)('sold by the house, speaks the language of the purchase and links to it: %s', async (language, subject, link) => {
    const key: SaleKey = { platform: 'STRIPE', orderId: 'pi_1', productId: 'siciliana' }
    const { code } = await record.execute({ ...key, status: 'APPROVED', email: 'comprador@example.com' })
    sales.arrivesOn = '2027-03-15'
    sales.bought = { language, delivered: false }
    await send.execute({ key, webOrigin: 'https://casa.example/' })
    expect(outbox[0].subject).toBe(subject)
    expect(outbox[0].text).toContain(link + code)
    sales.opened = true
    await send.execute({ key, webOrigin: 'https://casa.example/' })
    expect(outbox[1].text).toContain(link.replace('resgatar/', 'openings/siciliana'))
  })

  it('sent again after the course arrived, does not promise the day of a later presale', async () => {
    const key: SaleKey = { platform: 'STRIPE', orderId: 'pi_1', productId: 'siciliana' }
    await record.execute({ ...key, status: 'APPROVED', email: 'comprador@example.com' })
    sales.arrivesOn = '2027-09-15'
    sales.bought = { language: 'en', delivered: true }
    await send.execute({ key, webOrigin: 'https://casa.example' })
    expect(outbox[0].subject).toBe('Your course is ready: Defesa <Siciliana>')
    expect(outbox[0].text).not.toContain('2027')
  })

  it.each([
    [null, 'The course is already in your account'],
    ['2027-03-15', 'The lessons already made are in your account'],
  ])('a buyer whose account already has the course gets the course, not a code to redeem (arrives: %s)', async (arrivesOn, says) => {
    await record.execute(APPROVED)
    sales.opened = true
    sales.arrivesOn = arrivesOn
    sales.courseTitle = async () => ({ name: 'The Sicilian', language: 'en' as const, arrivesOn })
    await send.execute({ key: KEY, webOrigin: 'https://casa.example/' })
    const [{ text, html }] = outbox
    expect(text).toContain(says)
    expect(text).toContain('https://casa.example/openings/siciliana')
    for (const body of [text, html]) expect(body).not.toMatch(/resgatar|your code|\b\w{4}-\w{4}-\w{4}\b/)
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

  describe('settling a sale', () => {
    const at = { key: KEY, webOrigin: 'https://casa.example/' }
    let settle: SettleSale
    let broken: (mail: MailMessage) => boolean

    beforeEach(() => {
      broken = () => false
      const mailer = {
        send: async (mail: MailMessage) => {
          await Promise.resolve()
          if (broken(mail)) throw new Error('mail server')
          outbox.push(mail)
        },
      }
      settle = new SettleSale(sales, new SendCourseCode(sales, mailer, () => NOW), mailer, () => NOW)
    })

    it('three notices at once send the code once', async () => {
      await record.execute(APPROVED)
      await Promise.all([settle.execute(at), settle.execute(at), settle.execute(at)])
      await settle.execute(at)
      expect(outbox.map((mail) => mail.to)).toEqual(['comprador@example.com'])
    })

    it.each([
      ['the product opens no course', () => sales.products.clear(), APPROVED, 'Compra sem curso ligado: pedido HP1'],
      ['the notice came without an e-mail', () => {}, { ...APPROVED, email: null }, 'Compra sem o e-mail de quem comprou: pedido HP1'],
    ])('tells the house once when %s', async (_, prepare, notice, subject) => {
      prepare()
      await record.execute(notice)
      await settle.execute(at)
      await settle.execute(at)
      expect(outbox).toMatchObject([{ to: CONTACT_EMAIL, subject }])
      expect(outbox[0].text).toContain('Hotmart, pedido HP1, produto 77.')
      expect(outbox[0].text).toContain('https://casa.example/admin/vendas')
      expect(JSON.stringify(outbox)).not.toContain('comprador@example.com')
    })

    it('tells the house when the code did not leave, and the next notice tries again', async () => {
      await record.execute(APPROVED)
      broken = (mail) => mail.to !== CONTACT_EMAIL
      expect(await settle.execute(at)).toEqual({ codeNotSent: expect.any(Error) })
      await settle.execute(at)
      expect(outbox).toMatchObject([{ to: CONTACT_EMAIL, subject: 'O e-mail com o código não saiu: pedido HP1' }])
      broken = () => false
      await settle.execute(at)
      expect(outbox.map((mail) => mail.to)).toEqual([CONTACT_EMAIL, 'comprador@example.com'])
    })

    it('with the mail server down, neither the code nor the warning is taken as sent', async () => {
      await record.execute(APPROVED)
      broken = () => true
      expect(await settle.execute(at)).toEqual({ codeNotSent: expect.any(Error), houseNotTold: expect.any(Error) })
      broken = () => false
      await settle.execute(at)
      expect(outbox.map((mail) => mail.to)).toEqual(['comprador@example.com'])
    })

    it('says nothing about a refunded sale', async () => {
      sales.products.clear()
      await record.execute(REVERSED)
      await settle.execute(at)
      expect(outbox).toEqual([])
    })
  })

  it('an unreadable notice is told once an hour for each platform, with the names of the fields', async () => {
    let now = NOW
    const warn = new WarnUnreadableNotice({ send: async (mail) => void outbox.push(mail) }, () => now)
    const notice = { platform: 'KIWIFY' as const, field: 'Product.product_id', fields: ['order_id', 'Product.sku'] }
    await warn.execute(notice, 'https://casa.example')
    await warn.execute(notice, 'https://casa.example')
    await warn.execute({ ...notice, platform: 'HOTMART' }, 'https://casa.example')
    expect(outbox.map((mail) => mail.subject)).toEqual(['Um aviso da Kiwify não foi lido', 'Um aviso da Hotmart não foi lido'])
    expect(outbox[0].text).toContain('Campos que vieram, só os nomes: order_id, Product.sku.')
    now = new Date(NOW.getTime() + 60 * 60 * 1000)
    await warn.execute(notice, 'https://casa.example')
    expect(outbox).toHaveLength(3)
  })
})
