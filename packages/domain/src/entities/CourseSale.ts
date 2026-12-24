import { generateAccessCode, type RandomBytes } from './AccessCode'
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
// - of a product no course is linked to, only the order number is kept, never the buyer's e-mail
//   (the author may sell other things in the same account).
export function applyNotice(current: CourseSale | null, notice: SaleNotice, course: string | null, randomBytes: RandomBytes): CourseSale {
  const { platform, orderId, productId } = notice
  const sale = current ?? { platform, orderId, productId, status: 'APPROVED' as const, course: null, email: null, code: null, emailedAt: null }
  if (notice.status === 'REVERSED' || sale.status === 'REVERSED') {
    // Nothing left to deliver: the e-mail goes.
    return { ...sale, course: sale.course ?? course, status: 'REVERSED', email: null }
  }
  return linkSale({ ...sale, email: course ? (sale.email ?? notice.email) : null }, course, randomBytes)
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
  byHand: (code: string) => string
  why: string
}

const TEXTS: Record<Language, Texts> = {
  pt: {
    subject: (course) => `Seu curso está pronto: ${course}`,
    hello: 'Olá,',
    ready: (course) => `Sua compra de ${course} foi aprovada.`,
    how: 'Toque no botão, crie sua conta (ou entre na que já tem) e o curso abre. O link vale para uma conta só, então não repasse este e-mail.',
    action: 'Abrir o curso',
    byHand: (code) => `Se preferir digitar, seu código é ${code}.`,
    why: 'Você recebe este e-mail porque comprou um curso que abre na Casa Philidor. Dúvidas sobre o pagamento são com quem vendeu o curso.',
  },
  en: {
    subject: (course) => `Your course is ready: ${course}`,
    hello: 'Hi,',
    ready: (course) => `Your purchase of ${course} was approved.`,
    how: 'Press the button, create your account (or sign in to the one you have) and the course opens. The link works for one account only, so do not pass this e-mail on.',
    action: 'Open the course',
    byHand: (code) => `If you prefer to type it, your code is ${code}.`,
    why: 'You get this e-mail because you bought a course that opens on Casa Philidor. For questions about the payment, contact whoever sold you the course.',
  },
  es: {
    subject: (course) => `Tu curso está listo: ${course}`,
    hello: 'Hola,',
    ready: (course) => `Tu compra de ${course} fue aprobada.`,
    how: 'Toca el botón, crea tu cuenta (o entra en la que ya tienes) y el curso se abre. El enlace vale para una sola cuenta, así que no reenvíes este correo.',
    action: 'Abrir el curso',
    byHand: (code) => `Si prefieres escribirlo, tu código es ${code}.`,
    why: 'Recibes este correo porque compraste un curso que se abre en Casa Philidor. Las dudas sobre el pago son con quien vendió el curso.',
  },
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function courseDeliveryEmail(language: Language, { courseName, code, link }: { courseName: string; code: string; link: string }) {
  const t = TEXTS[language]
  const text = [t.hello, t.ready(courseName), t.how, `${t.action}: ${link}`, t.byHand(code), 'Casa Philidor', t.why].join('\n\n') + '\n'
  const paragraph = (content: string) => `<p style="margin:0 0 20px;font-size:17px;line-height:1.5">${escapeHtml(content)}</p>`
  // Plain, table-free markup with inline styles, like the study reminder.
  const html = `<!DOCTYPE html>
<html lang="${language}">
<body style="margin:0;padding:24px 16px;background:#f6f4ef;font-family:Georgia,'Times New Roman',serif;color:#1f1d1a">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e4dfd3;border-radius:12px;padding:28px 24px">
${paragraph(t.hello)}
${paragraph(t.ready(courseName))}
${paragraph(t.how)}
<p style="margin:0 0 24px"><a href="${escapeHtml(link)}" style="display:inline-block;background:#1f1d1a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-family:Arial,sans-serif;font-size:15px;font-weight:bold">${t.action}</a></p>
${paragraph(t.byHand(code))}
<p style="margin:0;font-size:15px">Casa Philidor</p>
</div>
<p style="max-width:480px;margin:16px auto 0;font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#7a7468;text-align:center">${escapeHtml(t.why)}</p>
</body>
</html>
`
  return { subject: t.subject(courseName), text, html }
}
