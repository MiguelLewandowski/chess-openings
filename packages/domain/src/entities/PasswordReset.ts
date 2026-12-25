import type { Language } from './Language'

// A reset link works for one hour and once. Only the hash of the token is stored, so a leaked
// database copy cannot be turned into working links.
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000

// Per account, whatever the address asking: without it anyone could flood someone's inbox.
export const MAX_RESET_EMAILS_PER_HOUR = 3

// Same floor as the sign-up form.
export const MIN_PASSWORD_LENGTH = 8

// Room for any real name; the menu, the profile and the e-mails are not made for a page of text.
export const MAX_NAME_LENGTH = 80

export const RESET_PASSWORD_PATH = '/redefinir-senha'

export const MAIL_SENDER = 'Casa Philidor <contato@casaphilidor.com>'

export function resetPasswordLink(base: string, token: string): string {
  return `${base.replace(/\/+$/, '')}${RESET_PASSWORD_PATH}?token=${encodeURIComponent(token)}`
}

const TEXTS: Record<Language, { subject: string; hello: string; body: string; ignore: string }> = {
  pt: {
    subject: 'Sua senha da Casa Philidor',
    hello: 'Olá',
    body: 'Alguém (provavelmente você) pediu uma senha nova para a sua conta na Casa Philidor. Para escolher a senha nova, abra este link. Ele vale por 1 hora e só funciona uma vez:',
    ignore: 'Se não foi você, pode ignorar este e-mail: a sua senha continua a mesma.',
  },
  en: {
    subject: 'Your Casa Philidor password',
    hello: 'Hi',
    body: 'Someone (probably you) asked for a new password for your Casa Philidor account. To choose the new password, open this link. It works for 1 hour and only once:',
    ignore: "If it wasn't you, you can ignore this e-mail: your password stays the same.",
  },
  es: {
    subject: 'Tu contraseña de Casa Philidor',
    hello: 'Hola',
    body: 'Alguien (seguramente tú) pidió una contraseña nueva para tu cuenta de Casa Philidor. Para elegir la contraseña nueva, abre este enlace. Vale por 1 hora y funciona una sola vez:',
    ignore: 'Si no fuiste tú, puedes ignorar este correo: tu contraseña sigue siendo la misma.',
  },
}

export function passwordResetEmail(language: Language, { name, link }: { name: string | null; link: string }) {
  const t = TEXTS[language]
  const greeting = name ? `${t.hello}, ${name}.` : `${t.hello},`
  return {
    subject: t.subject,
    text: `${greeting}\n\n${t.body}\n\n${link}\n\n${t.ignore}\n\nCasa Philidor\n`,
  }
}
