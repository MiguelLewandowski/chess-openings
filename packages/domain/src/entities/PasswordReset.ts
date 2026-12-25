import { greeting, houseEmail } from './HouseEmail'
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

const TEXTS: Record<Language, { subject: string; hello: string; asked: string; once: string; action: string; ignore: string }> = {
  pt: {
    subject: 'Sua senha da Casa Philidor',
    hello: 'Olá',
    asked: 'Alguém, provavelmente você, pediu uma senha nova para a sua conta.',
    once: 'O link vale por 1 hora e funciona uma vez só.',
    action: 'Escolher a senha nova',
    ignore: 'Se não foi você, não precisa fazer nada: a sua senha continua a mesma.',
  },
  en: {
    subject: 'Your Casa Philidor password',
    hello: 'Hi',
    asked: 'Someone, probably you, asked for a new password for your account.',
    once: 'The link works for 1 hour and only once.',
    action: 'Choose the new password',
    ignore: "If it wasn't you, there is nothing to do: your password stays the same.",
  },
  es: {
    subject: 'Tu contraseña de Casa Philidor',
    hello: 'Hola',
    asked: 'Alguien, seguramente tú, pidió una contraseña nueva para tu cuenta.',
    once: 'El enlace vale por 1 hora y funciona una sola vez.',
    action: 'Elegir la contraseña nueva',
    ignore: 'Si no fuiste tú, no tienes que hacer nada: tu contraseña sigue siendo la misma.',
  },
}

export function passwordResetEmail(language: Language, { name, link }: { name: string | null; link: string }) {
  const t = TEXTS[language]
  return houseEmail({
    language,
    subject: t.subject,
    hello: greeting(t.hello, name),
    body: [t.asked, t.once],
    action: { label: t.action, link },
    why: t.ignore,
  })
}
