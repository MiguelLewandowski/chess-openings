import { generateAccessCode, type RandomBytes } from './AccessCode'
import { houseEmail } from './HouseEmail'
import type { Language } from './Language'
import { CONTACT_EMAIL } from './PreviewNote'

// The sales platforms the app takes notices from: the author sells there, products of their own.
export type NoticePlatform = 'HOTMART' | 'KIWIFY'
export const NOTICE_PLATFORMS: readonly NoticePlatform[] = ['HOTMART', 'KIWIFY']

// STRIPE: the house's own checkout (see BuyCourse). It sells courses by name, so the product of such a
// sale is the course itself.
export type SalesPlatform = NoticePlatform | 'STRIPE'
export const SALES_PLATFORMS: readonly SalesPlatform[] = [...NOTICE_PLATFORMS, 'STRIPE']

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
  // REINSTATED: the bank decided the card's dispute for the house, so the course opens again. Only the
  // house's own checkout says it, because it reads the payment again at every notice.
  status: SaleStatus | 'REINSTATED'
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
// - a reversal is final: an approval that arrives after it does not open the course again, only a
//   REINSTATED does, with the same code and a new e-mail;
// - of a product no course is linked to, the buyer's e-mail waits for the link, but not for long
//   (SALE_EMAIL_WAIT_DAYS): the author may sell other things in the same account;
// - once the code left, the e-mail has done its job: a later notice does not bring it back.
export function applyNotice(current: CourseSale | null, notice: SaleNotice, course: string | null, randomBytes: RandomBytes): CourseSale {
  const { platform, orderId, productId } = notice
  const sale = current ?? { platform, orderId, productId, status: 'APPROVED' as const, course: null, email: null, code: null, emailedAt: null }
  if (notice.status === 'REINSTATED' && sale.status === 'REVERSED') {
    return linkSale({ ...sale, status: 'APPROVED', email: notice.email, emailedAt: null }, course, randomBytes)
  }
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

// The house's own e-mails may be opened on a device that never chose a language. Portuguese has no prefix.
export const siteIn = (language: Language, webOrigin: string): string => webOrigin.replace(/\/+$/, '') + (language === 'pt' ? '' : `/${language}`)

export const courseLink = (base: string, course: string): string => `${base.replace(/\/+$/, '')}/openings/${course}`

export const redeemLink = (base: string, code: string): string => `${base.replace(/\/+$/, '')}/resgatar/${code}`

interface Texts {
  subject: (course: string) => string
  hello: string
  ready: (course: string) => string
  how: string
  action: string
  // The course is in the buyer's account already: no code to use.
  inAccount: string
  byHand: string
  once: string
  // A course still being made, bought in its presale.
  presaleSubject: (course: string) => string
  presale: (course: string, day: string) => string
  presaleHow: string
  presaleInAccount: string
  // The course of the presale is whole now.
  arrivedSubject: (course: string) => string
  arrived: (course: string) => string
  arrivedInAccount: string
  firstLesson: string
  why: string
  whyHouse: string
}

const TEXTS: Record<Language, Texts> = {
  pt: {
    subject: (course) => `Seu curso está pronto: ${course}`,
    hello: 'Olá,',
    ready: (course) => `Sua compra de ${course} foi aprovada.`,
    how: 'Toque em “Abrir o curso” e crie sua conta, ou entre na que já tem.',
    action: 'Abrir o curso',
    inAccount: 'O curso já está na sua conta. Toque em “Abrir o curso” e, se for preciso, entre nela.',
    byHand: 'Se preferir digitar, este é o seu código:',
    once: 'O link e o código valem para uma conta só: não repasse este e-mail.',
    presaleSubject: (course) => `Sua compra está garantida: ${course}`,
    presale: (course, day) => `Sua compra de ${course} foi aprovada. O curso inteiro chega até ${day}. Se ele não for feito, seu dinheiro volta.`,
    presaleHow: 'As lições que já estão prontas abrem agora: toque em “Abrir o curso” e crie sua conta, ou entre na que já tem.',
    presaleInAccount: 'As lições que já estão prontas estão na sua conta. Toque em “Abrir o curso” e, se for preciso, entre nela.',
    arrivedSubject: (course) => `Seu curso chegou: ${course}`,
    arrived: (course) => `O curso que você comprou na pré-venda está completo: ${course}.`,
    arrivedInAccount: 'Ele já está na sua conta. Se for preciso, entre nela.',
    firstLesson: 'Abrir a primeira lição',
    whyHouse: `Você recebe este e-mail porque comprou um curso na Casa Philidor. Dúvidas sobre o pagamento: ${CONTACT_EMAIL}.`,
    why: 'Você recebe este e-mail porque comprou um curso que abre na Casa Philidor. Dúvidas sobre o pagamento são com quem vendeu o curso.',
  },
  en: {
    subject: (course) => `Your course is ready: ${course}`,
    hello: 'Hi,',
    ready: (course) => `Your purchase of ${course} was approved.`,
    how: 'Press “Open the course” and create your account, or sign in to the one you have.',
    action: 'Open the course',
    inAccount: 'The course is already in your account. Press “Open the course” and sign in if asked.',
    byHand: 'If you prefer to type it, this is your code:',
    once: 'The link and the code work for one account only: do not pass this e-mail on.',
    presaleSubject: (course) => `Your purchase is confirmed: ${course}`,
    presale: (course, day) => `Your purchase of ${course} was approved. The whole course arrives by ${day}. If it is not made, you get your money back.`,
    presaleHow: 'The lessons already made open now: press “Open the course” and create your account, or sign in to the one you have.',
    presaleInAccount: 'The lessons already made are in your account. Press “Open the course” and sign in if asked.',
    arrivedSubject: (course) => `Your course has arrived: ${course}`,
    arrived: (course) => `The course you bought in the presale is complete: ${course}.`,
    arrivedInAccount: 'It is already in your account. Sign in if asked.',
    firstLesson: 'Open the first lesson',
    whyHouse: `You get this e-mail because you bought a course on Casa Philidor. Questions about the payment: ${CONTACT_EMAIL}.`,
    why: 'You get this e-mail because you bought a course that opens on Casa Philidor. For questions about the payment, contact whoever sold you the course.',
  },
  es: {
    subject: (course) => `Tu curso está listo: ${course}`,
    hello: 'Hola,',
    ready: (course) => `Tu compra de ${course} fue aprobada.`,
    how: 'Toca “Abrir el curso” y crea tu cuenta, o entra en la que ya tienes.',
    action: 'Abrir el curso',
    inAccount: 'El curso ya está en tu cuenta. Toca “Abrir el curso” y, si hace falta, entra en ella.',
    byHand: 'Si prefieres escribirlo, este es tu código:',
    once: 'El enlace y el código valen para una sola cuenta: no reenvíes este correo.',
    presaleSubject: (course) => `Tu compra está confirmada: ${course}`,
    presale: (course, day) => `Tu compra de ${course} fue aprobada. El curso entero llega a más tardar el ${day}. Si no se hace, te devolvemos el dinero.`,
    presaleHow: 'Las lecciones que ya están listas se abren ahora: toca “Abrir el curso” y crea tu cuenta, o entra en la que ya tienes.',
    presaleInAccount: 'Las lecciones que ya están listas están en tu cuenta. Toca “Abrir el curso” y, si hace falta, entra en ella.',
    arrivedSubject: (course) => `Tu curso llegó: ${course}`,
    arrived: (course) => `El curso que compraste en la preventa ya está completo: ${course}.`,
    arrivedInAccount: 'Ya está en tu cuenta. Si hace falta, entra en ella.',
    firstLesson: 'Abrir la primera lección',
    whyHouse: `Recibes este correo porque compraste un curso en Casa Philidor. Dudas sobre el pago: ${CONTACT_EMAIL}.`,
    why: 'Recibes este correo porque compraste un curso que se abre en Casa Philidor. Las dudas sobre el pago son con quien vendió el curso.',
  },
}

const LOCALES: Record<Language, string> = { pt: 'pt-BR', en: 'en-US', es: 'es' }

// A plain date, the same for every reader: "January 31, 2027".
export const longDay = (language: Language, day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(LOCALES[language], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export interface CourseDelivery {
  courseName: string
  // null: the course is in the buyer's account already, and `link` is the course itself.
  code: string | null
  link: string
  // Set while the course is still being made.
  arrivesOn?: string | null
  // Sold on the house's own checkout: questions about the payment are for the house.
  soldByHouse?: boolean
}

export function courseDeliveryEmail(language: Language, { courseName, code, link, arrivesOn = null, soldByHouse = false }: CourseDelivery) {
  const t = TEXTS[language]
  return houseEmail({
    language,
    subject: arrivesOn ? t.presaleSubject(courseName) : t.subject(courseName),
    hello: t.hello,
    body: arrivesOn
      ? [t.presale(courseName, longDay(language, arrivesOn)), code ? t.presaleHow : t.presaleInAccount]
      : [t.ready(courseName), code ? t.how : t.inAccount],
    action: { label: t.action, link },
    ...(code && { code: { label: t.byHand, value: code }, after: [t.once] }),
    why: soldByHouse ? t.whyHouse : t.why,
  })
}

export interface CourseArrival {
  courseName: string
  // null: the course is in an account already.
  code: string | null
  link: string
  // `link` opens the first lesson, and not the page of the course.
  toLesson: boolean
}

export function courseArrivedEmail(language: Language, { courseName, code, link, toLesson }: CourseArrival) {
  const t = TEXTS[language]
  return houseEmail({
    language,
    subject: t.arrivedSubject(courseName),
    hello: t.hello,
    body: [t.arrived(courseName), code ? t.how : t.arrivedInAccount],
    action: { label: toLesson ? t.firstLesson : t.action, link },
    ...(code && { code: { label: t.byHand, value: code }, after: [t.once] }),
    why: t.whyHouse,
  })
}
