import type { Language } from './Language'
import { houseEmail } from './HouseEmail'

// Why the money of a purchase goes back:
// - COUNTRY: paid from a country the house does not sell to;
// - REPEATED: the buyer already had this course;
// - PRESALE: the course of the presale will not be made;
// - BY_HAND: someone returned it on the payment company's own page.
export type ReturnReason = 'COUNTRY' | 'REPEATED' | 'PRESALE' | 'BY_HAND'

// ASKED: the payment company was not told yet, or did not take it. PENDING: it took the order and the
// money has not left (often because the balance is short). Only DONE is money returned.
export type ReturnState = 'ASKED' | 'PENDING' | 'DONE' | 'FAILED'

export interface MoneyReturn {
  state: Exclude<ReturnState, 'ASKED'>
  // The company's own word for what holds it ("insufficient_funds"); null when nothing does.
  problem: string | null
}

// A payment as the payment company tells it now. Notices repeat and arrive out of order, so they only
// say which payment to read again.
export interface CoursePayment {
  id: string
  course: string
  paid: boolean
  paidAt: Date
  userId: string | null
  email: string | null
  language: Language
  // In cents, and the currency's code.
  amount: number
  currency: string
  // The course was still being made when it was bought.
  presale: boolean
  // Where the card's bill goes and where the card was issued, when known.
  countries: string[]
  // The bank is deciding a dispute, or decided it for the buyer.
  disputed: boolean
  // There was a dispute and the bank decided it for the house: the money stays.
  disputeWon: boolean
  // The whole amount going back; a part of it returned by hand changes nothing here.
  moneyReturn: MoneyReturn | null
}

// The money side of a sale of the house: what was paid and whether it has to go back. The course side
// (code, e-mail, access) is its CourseSale.
export interface CoursePurchase {
  paymentId: string
  course: string
  userId: string | null
  // Forgotten once the money is back.
  email: string | null
  language: Language
  amount: number
  currency: string
  country: string | null
  presale: boolean
  // The course of its presale was made. Calling off a later presale of the same course is not about it.
  deliveredAt: Date | null
  paidAt: Date
  disputed: boolean
  returnReason: ReturnReason | null
  returnState: ReturnState | null
  returnProblem: string | null
}

// How many purchases, and how much they paid, in cents.
export interface PresaleTally {
  count: number
  total: number
}

export interface PurchaseContext {
  closedCountries: readonly string[]
  // The buyer already had the course before this payment: opened, or paid for.
  alreadyHasCourse: boolean
  presaleCalledOff: boolean
  // The course is made by now: a page to pay opened in the presale stays open for a while.
  courseReady: boolean
}

function reasonToReturn(payment: CoursePayment, context: PurchaseContext, delivered: boolean): ReturnReason | null {
  if (payment.countries.some((country) => context.closedCountries.includes(country))) return 'COUNTRY'
  if (context.alreadyHasCourse) return 'REPEATED'
  return payment.presale && !delivered && context.presaleCalledOff ? 'PRESALE' : null
}

// What the purchase becomes after reading its payment. Whether the money goes back is decided once, the
// first time the payment is seen, and again when a dispute ends: meanwhile the buyer may have paid for
// the course again, or its presale been called off. Otherwise only the payment company's word changes it.
export function applyPayment(current: CoursePurchase | null, payment: CoursePayment, context: PurchaseContext): CoursePurchase {
  const undisputed = !!current?.disputed && payment.disputeWon
  const reason = current && !undisputed ? current.returnReason : (current?.returnReason ?? reasonToReturn(payment, context, !!current?.deliveredAt))
  const purchase: CoursePurchase = current ?? {
    paymentId: payment.id,
    course: payment.course,
    userId: payment.userId,
    email: payment.email,
    language: payment.language,
    amount: payment.amount,
    currency: payment.currency,
    country: payment.countries[0] ?? null,
    presale: payment.presale,
    deliveredAt: payment.presale && context.courseReady ? payment.paidAt : null,
    paidAt: payment.paidAt,
    disputed: false,
    returnReason: reason,
    returnState: reason && 'ASKED',
    returnProblem: null,
  }
  const disputed = payment.disputed || (purchase.disputed && !payment.disputeWon)
  // Two notices read at once: the slower one still tells how it was before the money left.
  const older = purchase.returnState === 'DONE' && payment.moneyReturn?.state === 'PENDING'
  if (payment.moneyReturn && !older) {
    const { state, problem } = payment.moneyReturn
    // Whoever returned it by hand talks to the buyer: no e-mail to send, so no address to keep.
    const email = reason ? purchase.email : null
    return { ...purchase, email, disputed, returnReason: reason ?? 'BY_HAND', returnState: state, returnProblem: problem }
  }
  // The card's bank is already taking the money: returning it too would pay the buyer twice.
  if (disputed && purchase.returnState === 'ASKED') return { ...purchase, disputed, returnState: null }
  if (undisputed && reason) return { ...purchase, disputed, returnReason: reason, returnState: purchase.returnState ?? 'ASKED' }
  return { ...purchase, disputed }
}

// The names the payment company gives to "there is no money in the account".
export const NO_BALANCE: readonly string[] = ['insufficient_funds', 'balance_insufficient']

// The buyer has neither the course nor the money, and waiting alone will not fix it.
export const isStuck = ({ returnState, returnProblem }: Pick<CoursePurchase, 'returnState' | 'returnProblem'>): boolean =>
  returnState === 'FAILED' || (returnState !== null && returnState !== 'DONE' && returnProblem !== null)

// The course stays with the buyer.
export const isKept = ({ disputed, returnReason }: Pick<CoursePurchase, 'disputed' | 'returnReason'>): boolean => !disputed && !returnReason

// Paid for a course still being made: the money goes back if its presale is called off.
export const awaitsCourse = (purchase: Pick<CoursePurchase, 'presale' | 'deliveredAt' | 'disputed' | 'returnReason'>): boolean =>
  purchase.presale && !purchase.deliveredAt && isKept(purchase)

export const tallyOf = (purchases: readonly Pick<CoursePurchase, 'amount'>[]): PresaleTally => ({
  count: purchases.length,
  total: purchases.reduce((sum, { amount }) => sum + amount, 0),
})

interface Texts {
  subject: (course: string) => string
  hello: string
  reasons: Record<Exclude<ReturnReason, 'BY_HAND'>, (course: string) => string>
  back: string
  action: string
  why: string
}

const TEXTS: Record<Language, Texts> = {
  pt: {
    subject: (course) => `Seu dinheiro voltou: ${course}`,
    hello: 'Olá,',
    reasons: {
      COUNTRY: (course) => `Ainda não vendemos para o país do seu cartão, então a compra de ${course} foi desfeita.`,
      REPEATED: (course) => `Você já tinha ${course}, então a segunda compra foi desfeita. O curso continua com você.`,
      PRESALE: (course) => `${course} não vai ser feito, e a pré-venda prometia o dinheiro de volta.`,
    },
    back: 'Devolvemos o valor inteiro para o mesmo cartão. O banco costuma levar de 5 a 10 dias úteis para mostrar.',
    action: 'Abrir a Casa Philidor',
    why: 'Você recebe este e-mail porque pagou por um curso na Casa Philidor.',
  },
  en: {
    subject: (course) => `Your money is on its way back: ${course}`,
    hello: 'Hi,',
    reasons: {
      COUNTRY: (course) => `We do not sell to the country of your card yet, so your purchase of ${course} was undone.`,
      REPEATED: (course) => `You already had ${course}, so the second purchase was undone. The course is still yours.`,
      PRESALE: (course) => `${course} will not be made, and the presale promised your money back.`,
    },
    back: 'We returned the full amount to the same card. Banks usually take 5 to 10 business days to show it.',
    action: 'Open Casa Philidor',
    why: 'You get this e-mail because you paid for a course on Casa Philidor.',
  },
  es: {
    subject: (course) => `Tu dinero va de vuelta: ${course}`,
    hello: 'Hola,',
    reasons: {
      COUNTRY: (course) => `Todavía no vendemos en el país de tu tarjeta, así que la compra de ${course} se deshizo.`,
      REPEATED: (course) => `Ya tenías ${course}, así que la segunda compra se deshizo. El curso sigue siendo tuyo.`,
      PRESALE: (course) => `${course} no se va a hacer, y la preventa prometía devolver el dinero.`,
    },
    back: 'Devolvimos el importe completo a la misma tarjeta. El banco suele tardar de 5 a 10 días hábiles en mostrarlo.',
    action: 'Abrir Casa Philidor',
    why: 'Recibes este correo porque pagaste un curso en Casa Philidor.',
  },
}

export function moneyReturnedEmail(language: Language, { courseName, reason, link }: { courseName: string; reason: Exclude<ReturnReason, 'BY_HAND'>; link: string }) {
  const t = TEXTS[language]
  return houseEmail({
    language,
    subject: t.subject(courseName),
    hello: t.hello,
    body: [t.reasons[reason](courseName), t.back],
    action: { label: t.action, link },
    why: t.why,
  })
}

// The administrator reads Portuguese.
export function returnStuckEmail({ paymentId, returnState, returnProblem }: Pick<CoursePurchase, 'paymentId' | 'returnState' | 'returnProblem'>, salesPage: string) {
  const noBalance = returnProblem !== null && NO_BALANCE.includes(returnProblem)
  return houseEmail({
    language: 'pt',
    subject: 'Um dinheiro ainda não foi devolvido',
    hello: 'Olá,',
    body: [
      noBalance
        ? 'A Stripe não tem saldo para devolver uma compra. Quem comprou está sem o curso e sem o dinheiro.'
        : `Uma devolução não saiu (${returnState === 'FAILED' ? 'a Stripe desistiu dela' : 'a Stripe não aceitou o pedido'}). Quem comprou está sem o curso e sem o dinheiro.`,
      `Pagamento ${paymentId}. Motivo dado pela Stripe: ${returnProblem ?? 'nenhum'}.`,
      noBalance ? 'Ponha saldo na Stripe. A devolução segue sozinha.' : 'Abra Vendas e veja a lista do que ainda não foi devolvido.',
    ],
    action: { label: 'Abrir Vendas', link: salesPage },
    why: 'A casa avisa no máximo uma vez por hora quando uma devolução para.',
  })
}
