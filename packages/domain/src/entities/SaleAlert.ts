import type { NoticePlatform, SaleKey, SalesPlatform } from './CourseSale'
import { houseEmail } from './HouseEmail'

// Why an approved purchase has not reached its buyer:
// - UNLINKED: nobody said which course the product opens;
// - NO_EMAIL: there is a code and no address to send it to;
// - MAIL_NOT_SENT: the e-mail with the code did not leave.
export type SaleAlertReason = 'UNLINKED' | 'NO_EMAIL' | 'MAIL_NOT_SENT'

export const PLATFORM_NAMES: Record<SalesPlatform, string> = { HOTMART: 'Hotmart', KIWIFY: 'Kiwify', STRIPE: 'Stripe' }

interface AlertText {
  subject: string
  happened: string
  steps: readonly string[]
}

// The administrator reads Portuguese.
const ALERTS: Record<SaleAlertReason, AlertText> = {
  UNLINKED: {
    subject: 'Compra sem curso ligado',
    happened: 'Uma compra foi aprovada, mas o produto não está ligado a nenhum curso. Quem comprou ainda não recebeu o código.',
    steps: [
      '1. Abra Vendas e ligue o produto ao curso, em “Qual produto abre qual curso”.',
      '2. O código sai sozinho para quem comprou. Se o pedido disser que falta o e-mail, digite-o ali mesmo.',
      'Se foi o teste da plataforma, ou um produto que não abre curso aqui, não precisa fazer nada.',
    ],
  },
  NO_EMAIL: {
    subject: 'Compra sem o e-mail de quem comprou',
    happened: 'Uma compra foi aprovada e o código está pronto, mas não temos o e-mail de quem comprou.',
    steps: ['1. Procure o pedido na plataforma e copie o e-mail de quem comprou.', '2. Abra Vendas, digite o e-mail no pedido e toque em “Enviar o código”.'],
  },
  MAIL_NOT_SENT: {
    subject: 'O e-mail com o código não saiu',
    happened: 'Uma compra foi aprovada e o código está pronto, mas o e-mail para quem comprou não saiu.',
    steps: ['1. Abra Vendas e confira se o e-mail do pedido está escrito certo.', '2. Toque em “Enviar o código”.', '3. Se não sair de novo, toque em “Copiar o link” e mande o link do seu e-mail.'],
  },
}

export function saleAlertEmail(reason: SaleAlertReason, { platform, orderId, productId }: SaleKey, salesPage: string) {
  const { subject, happened, steps } = ALERTS[reason]
  return houseEmail({
    language: 'pt',
    subject: `${subject}: pedido ${orderId}`,
    hello: 'Olá,',
    body: [happened, `${PLATFORM_NAMES[platform]}, pedido ${orderId}, produto ${productId}.`, ...steps],
    action: { label: 'Abrir Vendas', link: salesPage },
    why: 'A casa avisa uma vez por pedido quando uma compra não vira código.',
  })
}

export interface UnreadableNotice {
  platform: NoticePlatform
  // The field the app looked for.
  field: string
  // The names of the fields that came, never what was in them.
  fields: readonly string[]
}

export function unreadableNoticeEmail({ platform, field, fields }: UnreadableNotice, salesPage: string) {
  const name = PLATFORM_NAMES[platform]
  return houseEmail({
    language: 'pt',
    subject: `Um aviso da ${name} não foi lido`,
    hello: 'Olá,',
    body: [
      `A ${name} mandou um aviso verdadeiro, mas não deu para ler o campo “${field}”. Pode ser uma compra que ficou sem código, e ela não aparece em Vendas.`,
      `1. Na ${name}, veja no registro dos avisos qual foi o pedido.`,
      '2. Se for uma compra aprovada, crie um código em Códigos de acesso e mande a quem comprou.',
      `3. Encaminhe este e-mail a quem cuida do código do site: o conserto é acertar o nome do campo. Depois, peça à ${name} para enviar o aviso de novo.`,
    ],
    action: { label: 'Abrir Vendas', link: salesPage },
    after: [fields.length > 0 ? `Campos que vieram, só os nomes: ${fields.join(', ')}.` : 'O aviso veio vazio ou em um formato que não é JSON.'],
    why: `A casa avisa no máximo uma vez por hora quando não consegue ler um aviso da ${name}.`,
  })
}
