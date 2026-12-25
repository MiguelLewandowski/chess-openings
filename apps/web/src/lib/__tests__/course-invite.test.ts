import { describe, expect, it } from 'vitest'
import type { CourseOffer, OpeningDetail, PriceNow } from '@chess-openings/domain'
import { messagesFor } from '@/i18n/messages'
import { courseInvite, courseLine } from '../course-invite'

const lessons = [1, 2, 3].map((order) => ({ id: `l${order}`, title: `Lição ${order}`, order, branch: null }))
const course = (offer: CourseOffer | null, freeLessonCount = 1, price: PriceNow | null = null) =>
  ({
    name: 'Finais de Exemplo',
    slug: 'finais-de-exemplo',
    language: 'pt',
    isTutorial: false,
    family: null,
    style: null,
    lessons,
    cover: null,
    offer,
    price,
    access: { status: 'PUBLISHED', mode: 'PAID', freeLessonCount, granted: false },
  }) as unknown as OpeningDetail

const author = { name: 'Professor Exemplo', photo: null, bio: null, links: [] }
const sold = { author, buyUrl: 'https://loja.exemplo.com/curso', priceText: 'R$ 10' }
const invite = (offer: CourseOffer | null, free?: number) => courseInvite(course(offer, free), 'fim', 'pt', messagesFor('pt'))

describe('courseLine', () => {
  const line = (offer: CourseOffer | null) => courseLine(course(offer, 2), 'pt', messagesFor('pt'))

  it('says the size and the price, and leads to the course page', () => {
    expect(line(sold)).toEqual({ label: 'O livro inteiro: 3 lições, R$ 10', href: '/openings/finais-de-exemplo' })
    expect(line({ ...sold, priceText: null })?.label).toBe('O livro inteiro: 3 lições')
  })

  it('offers nothing that is not on sale', () => {
    expect(line(null)).toBeNull()
    expect(line({ ...sold, buyUrl: null, priceText: null })).toBeNull()
  })
})

describe('courseInvite', () => {
  it('counts what the course opens, names who is paid and leads to the checkout', () => {
    const { rest, how, action, code } = invite(sold)
    expect(rest).toBe('As outras 2 lições abrem com o curso completo.')
    expect(how).toBe('Você paga no site de Professor Exemplo e recebe o código por e-mail.')
    expect(action.label).toBe('Comprar por R$ 10')
    expect(action.buy).toEqual({ course: 'finais-de-exemplo', place: 'fim' })
    expect(new URL(action.href).searchParams.get('sck')).toBe('casaphilidor_fim')
    expect(code?.href).toBe('/resgatar')
  })

  it('speaks of a single lesson and of a price nobody filled in', () => {
    const { rest, action } = invite({ ...sold, priceText: null }, 2)
    expect(rest).toBe('A outra lição abre com o curso completo.')
    expect(action.label).toBe('Comprar o curso')
  })

  it('leads to the page of the house when it sells the course itself', () => {
    const price: PriceNow = { currency: 'USD', amount: 2000, laterAmount: 3000, presaleEndsOn: '2027-01-31', arrivesOn: '2027-03-15' }
    const { how, action } = courseInvite(course(sold, 1, price), 'fim', 'pt', messagesFor('pt'))
    expect(action).toEqual({ label: 'Comprar por US$\u00a020', href: '/comprar/finais-de-exemplo', buy: { course: 'finais-de-exemplo', place: 'fim' } })
    expect(how).toBe('O curso chega em 15 de março de 2027. Se ele não for feito, você recebe todo o dinheiro de volta.')
  })

  it('leads to the course page when the course is not on sale', () => {
    expect(invite(null)).toMatchObject({ how: null, code: null, action: { label: 'Ver o curso completo', href: '/openings/finais-de-exemplo', buy: null } })
  })
})
