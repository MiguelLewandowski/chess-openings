import { generateAccessCode, type RandomBytes } from './AccessCode'
import { houseEmail } from './HouseEmail'
import type { Language } from './Language'

// The sales platforms the app takes notices from. The author sells there; the app never charges.
export type SalesPlatform = 'HOTMART' | 'KIWIFY'
export const SALES_PLATFORMS: readonly SalesPlatform[] = ['HOTMART', 'KIWIFY']

// REVERSED: refunded, or charged back by the card.
export type SaleStatus = 'APPROVED' | 'REVERSED'

// The product counts too: one order may carry two of them.
export interface SaleKey {
  platform: SalesPlatform
  orderId: string
  productId: string
}

// What a platform's notice says, in the app's words.
export interface SaleNotice extends SaleKey {
  status: SaleStatus
  // Only to deliver the code. A platform may leave it out.
  email: string | null
}

export interface CourseSale extends SaleKey {
  status: SaleStatus
  // null: the product was not linked to a course yet.
  course: string | null
  email: string | null
  // The single-use code of this order; null until there is a course to open.
  code: string | null
  emailedAt: Date | null
}

// What the sale becomes after a notice. Notices may repeat and arrive out of order:
// - a repeated approval changes nothing (the code is made once);
// - a reversal is final: an approval that arrives after it does not open the course again;
// - of a product no course is linked to, the buyer's e-mail waits for the link, but not for long
//   (SALE_EMAIL_WAIT_DAYS): the author may sell other things in the same account;
// - once the code left, the e-mail has done its job: a later notice does not bring it back.
export function applyNotice(current: CourseSale | null, notice: SaleNotice, course: string | null, randomBytes: RandomBytes): CourseSale {
  const { platform, orderId, productId } = notice
  const sale = current ?? { platform, orderId, productId, status: 'APPROVED' as const, course: null, email: null, code: null, emailedAt: null }
  if (notice.status === 'REVERSED' || sale.status === 'REVERSED') {
    // Nothing left to deliver: the e-mail goes.
    return { ...sale, course: sale.course ?? course, status: 'REVERSED', email: null }
  }
  return linkSale({ ...sale, email: sale.email ?? (sale.emailedAt ? null : notice.email) }, course, randomBytes)
}

// Gives an approved sale its course and its code, once.
export function linkSale(sale: CourseSale, course: string | null, randomBytes: RandomBytes): CourseSale {
  if (sale.status === 'REVERSED' || sale.code || !course) return sale
  return { ...sale, course, code: generateAccessCode(randomBytes) }
}

export const redeemLink = (base: string, code: string): string => `${base.replace(/\/+$/, '')}/resgatar/${code}`

interface Texts {
  subject: (course: string) => string
  hello: string
  ready: (course: string) => string
  how: string
  action: string
  byHand: string
  once: string
  why: string
}

const TEXTS: Record<Language, Texts> = {
  pt: {
    subject: (course) => `Seu curso está pronto: ${course}`,
    hello: 'Olá,',
    ready: (course) => `Sua compra de ${course} foi aprovada.`,
    how: 'Toque em “Abrir o curso” e crie sua conta, ou entre na que já tem.',
    action: 'Abrir o curso',
    byHand: 'Se preferir digitar, este é o seu código:',
    once: 'O link e o código valem para uma conta só: não repasse este e-mail.',
    why: 'Você recebe este e-mail porque comprou um curso que abre na Casa Philidor. Dúvidas sobre o pagamento são com quem vendeu o curso.',
  },
  en: {
    subject: (course) => `Your course is ready: ${course}`,
    hello: 'Hi,',
    ready: (course) => `Your purchase of ${course} was approved.`,
    how: 'Press “Open the course” and create your account, or sign in to the one you have.',
    action: 'Open the course',
    byHand: 'If you prefer to type it, this is your code:',
    once: 'The link and the code work for one account only: do not pass this e-mail on.',
    why: 'You get this e-mail because you bought a course that opens on Casa Philidor. For questions about the payment, contact whoever sold you the course.',
  },
  es: {
    subject: (course) => `Tu curso está listo: ${course}`,
    hello: 'Hola,',
    ready: (course) => `Tu compra de ${course} fue aprobada.`,
    how: 'Toca “Abrir el curso” y crea tu cuenta, o entra en la que ya tienes.',
    action: 'Abrir el curso',
    byHand: 'Si prefieres escribirlo, este es tu código:',
    once: 'El enlace y el código valen para una sola cuenta: no reenvíes este correo.',
    why: 'Recibes este correo porque compraste un curso que se abre en Casa Philidor. Las dudas sobre el pago son con quien vendió el curso.',
  },
}

export function courseDeliveryEmail(language: Language, { courseName, code, link }: { courseName: string; code: string; link: string }) {
  const t = TEXTS[language]
  return houseEmail({
    language,
    subject: t.subject(courseName),
    hello: t.hello,
    body: [t.ready(courseName), t.how],
    action: { label: t.action, link },
    code: { label: t.byHand, value: code },
    after: [t.once],
    why: t.why,
  })
}
