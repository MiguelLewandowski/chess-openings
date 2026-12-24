import type { Language } from './Language'

// The reminder goes out once a day, in the evening, on the Brasília calendar: "studied today"
// and "already mailed today" are both decided on that calendar, not on UTC.
export const REMINDER_TIME_ZONE = 'America/Sao_Paulo'

// Days away (counted from the first day the reviews waited after the last study) on which a
// reminder goes out. Day 7 is the last one and says so; after it the student only hears from
// us again after studying. Spaced on purpose: the sending domain is new and must not look like spam.
export const REMINDER_DAYS: readonly number[] = [1, 2, 4, 7]
export const LAST_REMINDER_DAY = REMINDER_DAYS[REMINDER_DAYS.length - 1]

export const REVIEWS_PATH = '/painel'
export const UNSUBSCRIBE_PATH = '/lembretes/descadastrar'
// RFC 8058: the mail client POSTs here when the reader presses its own "unsubscribe" button.
export const ONE_CLICK_UNSUBSCRIBE_PATH = '/lembretes/descadastrar/one-click'

const DAY_MS = 24 * 60 * 60 * 1000

const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: REMINDER_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** The date (YYYY-MM-DD) of an instant on the Brasília calendar. */
export function brasiliaDay(date: Date): string {
  return dayFormat.format(date)
}

const dayNumber = (day: string): number => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS)

/**
 * Which day away the student is on: 1 on the first day the reviews waited for them after their
 * last study. The count starts at the later of "the day after the last study" and "the day the
 * oldest review fell due", so a review that comes back after a long interval starts at day 1
 * instead of being treated as a month of absence. Null when they already studied today.
 */
export function absenceDay({ now, lastStudyDate, oldestDue }: {
  now: Date
  lastStudyDate: Date | null
  oldestDue: Date
}): number | null {
  const today = dayNumber(brasiliaDay(now))
  const lastStudy = lastStudyDate ? dayNumber(brasiliaDay(lastStudyDate)) : null
  if (lastStudy !== null && lastStudy >= today) return null

  const waitingSince = Math.max(lastStudy === null ? -Infinity : lastStudy + 1, dayNumber(brasiliaDay(oldestDue)))
  return today - waitingSince + 1
}

export const isReminderDay = (day: number): boolean => REMINDER_DAYS.includes(day)

const withPath = (base: string, path: string) => `${base.replace(/\/+$/, '')}${path}`

export const reviewsLink = (base: string) => withPath(base, REVIEWS_PATH)

export const unsubscribeLink = (base: string, token: string) =>
  `${withPath(base, UNSUBSCRIBE_PATH)}?token=${encodeURIComponent(token)}`

export const oneClickUnsubscribeLink = (base: string, token: string) =>
  `${withPath(base, ONE_CLICK_UNSUBSCRIBE_PATH)}?token=${encodeURIComponent(token)}`

interface Texts {
  subject: (count: number) => string
  hello: string
  waiting: (count: number, course: string) => string
  action: string
  final: string
  why: string
  unsubscribe: string
}

const TEXTS: Record<Language, Texts> = {
  pt: {
    subject: (n) => (n === 1 ? '1 revisão esperando por você' : `${n} revisões esperando por você`),
    hello: 'Olá',
    waiting: (n, course) =>
      n === 1
        ? `Você tem 1 revisão de ${course} para hoje. Leva poucos minutos e ajuda a não esquecer a linha.`
        : `Você tem ${n} revisões de ${course} para hoje. Levam poucos minutos e ajudam a não esquecer as linhas.`,
    action: 'Fazer as revisões',
    final: 'Parece que os lembretes não estão ajudando agora, então vamos pausar por aqui. Quando você voltar a estudar, eles voltam sozinhos.',
    why: 'Você recebe este e-mail porque os lembretes da sua conta na Casa Philidor estão ligados.',
    unsubscribe: 'Não quero mais receber lembretes',
  },
  en: {
    subject: (n) => (n === 1 ? '1 review waiting for you' : `${n} reviews waiting for you`),
    hello: 'Hi',
    waiting: (n, course) =>
      n === 1
        ? `You have 1 review of ${course} for today. It takes a few minutes and keeps the line fresh.`
        : `You have ${n} reviews of ${course} for today. They take a few minutes and keep the lines fresh.`,
    action: 'Do my reviews',
    final: "It looks like the reminders aren't helping right now, so we'll pause them here. They come back on their own when you study again.",
    why: 'You get this e-mail because the reminders of your Casa Philidor account are on.',
    unsubscribe: "I don't want reminders anymore",
  },
  es: {
    subject: (n) => (n === 1 ? '1 repaso te está esperando' : `${n} repasos te están esperando`),
    hello: 'Hola',
    waiting: (n, course) =>
      n === 1
        ? `Tienes 1 repaso de ${course} para hoy. Lleva pocos minutos y ayuda a no olvidar la línea.`
        : `Tienes ${n} repasos de ${course} para hoy. Llevan pocos minutos y ayudan a no olvidar las líneas.`,
    action: 'Hacer los repasos',
    final: 'Parece que los recordatorios no están ayudando ahora, así que los pausamos aquí. Vuelven solos cuando vuelvas a estudiar.',
    why: 'Recibes este correo porque los recordatorios de tu cuenta en Casa Philidor están activados.',
    unsubscribe: 'No quiero recibir más recordatorios',
  },
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export interface StudyReminderContent {
  name: string | null
  dueCount: number
  courseName: string
  reviewsLink: string
  unsubscribeLink: string
  // The last reminder of the cadence: tells the student we are pausing.
  final: boolean
}

export function studyReminderEmail(language: Language, content: StudyReminderContent) {
  const t = TEXTS[language]
  const greeting = content.name ? `${t.hello}, ${content.name}.` : `${t.hello},`
  const waiting = t.waiting(content.dueCount, content.courseName)

  const text = [
    greeting,
    waiting,
    `${t.action}: ${content.reviewsLink}`,
    ...(content.final ? [t.final] : []),
    'Casa Philidor',
    `${t.why} ${t.unsubscribe}: ${content.unsubscribeLink}`,
  ].join('\n\n') + '\n'

  const htmlGreeting = content.name ? `${t.hello}, ${escapeHtml(content.name)}.` : `${t.hello},`
  const htmlWaiting = escapeHtml(t.waiting(content.dueCount, '\u0000')).replace(
    '\u0000',
    `<strong>${escapeHtml(content.courseName)}</strong>`,
  )
  // Plain, table-free markup with inline styles: it renders the same in Gmail, Outlook and
  // phone clients, and is light enough not to look like a newsletter.
  const html = `<!DOCTYPE html>
<html lang="${language}">
<body style="margin:0;padding:24px 16px;background:#f6f4ef;font-family:Georgia,'Times New Roman',serif;color:#1f1d1a">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e4dfd3;border-radius:12px;padding:28px 24px">
<p style="margin:0 0 16px;font-size:17px">${htmlGreeting}</p>
<p style="margin:0 0 24px;font-size:17px;line-height:1.5">${htmlWaiting}</p>
<p style="margin:0 0 24px"><a href="${escapeHtml(content.reviewsLink)}" style="display:inline-block;background:#1f1d1a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-family:Arial,sans-serif;font-size:15px;font-weight:bold">${t.action}</a></p>
${content.final ? `<p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#5a554c">${escapeHtml(t.final)}</p>\n` : ''}<p style="margin:0;font-size:15px">Casa Philidor</p>
</div>
<p style="max-width:480px;margin:16px auto 0;font-family:Arial,sans-serif;font-size:12px;line-height:1.5;color:#7a7468;text-align:center">${escapeHtml(t.why)} <a href="${escapeHtml(content.unsubscribeLink)}" style="color:#7a7468">${escapeHtml(t.unsubscribe)}</a></p>
</body>
</html>
`
  return { subject: t.subject(content.dueCount), text, html }
}
