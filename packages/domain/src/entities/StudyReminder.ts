import { greeting, houseEmail } from './HouseEmail'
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
  repertoire: (count: number) => string
  action: string
  final: string
  why: string
  unsubscribe: string
}

const TEXTS: Record<Language, Texts> = {
  pt: {
    subject: (n) => (n === 1 ? '1 cartão esperando por você' : `${n} cartões esperando por você`),
    hello: 'Olá',
    waiting: (n, course) =>
      n === 1
        ? `Você tem 1 cartão de ${course} para hoje. Leva poucos minutos e ajuda a não esquecer a linha.`
        : `Você tem ${n} cartões de ${course} para hoje. Levam poucos minutos e ajudam a não esquecer as linhas.`,
    repertoire: (n) =>
      n === 1
        ? 'Você tem 1 lance do seu repertório para hoje. Leva um minuto e ajuda a não esquecer.'
        : `Você tem ${n} lances do seu repertório para hoje. Levam poucos minutos e ajudam a não esquecer.`,
    action: 'Abrir os cartões',
    final: 'Parece que os lembretes não estão ajudando agora, então vamos pausar por aqui. Quando você voltar a estudar, eles voltam sozinhos.',
    why: 'Você recebe este e-mail porque os lembretes da sua conta na Casa Philidor estão ligados.',
    unsubscribe: 'Não quero mais receber lembretes',
  },
  en: {
    subject: (n) => (n === 1 ? '1 card waiting for you' : `${n} cards waiting for you`),
    hello: 'Hi',
    waiting: (n, course) =>
      n === 1
        ? `You have 1 card from ${course} for today. It takes a few minutes and keeps the line fresh.`
        : `You have ${n} cards from ${course} for today. They take a few minutes and keep the lines fresh.`,
    repertoire: (n) =>
      n === 1
        ? 'You have 1 move of your repertoire for today. It takes a minute and keeps it fresh.'
        : `You have ${n} moves of your repertoire for today. They take a few minutes and stay fresh.`,
    action: 'Open my cards',
    final: "It looks like the reminders aren't helping right now, so we'll pause them here. They come back on their own when you study again.",
    why: 'You get this e-mail because the reminders of your Casa Philidor account are on.',
    unsubscribe: "I don't want reminders anymore",
  },
  es: {
    subject: (n) => (n === 1 ? '1 tarjeta te está esperando' : `${n} tarjetas te están esperando`),
    hello: 'Hola',
    waiting: (n, course) =>
      n === 1
        ? `Tienes 1 tarjeta de ${course} para hoy. Lleva pocos minutos y ayuda a no olvidar la línea.`
        : `Tienes ${n} tarjetas de ${course} para hoy. Llevan pocos minutos y ayudan a no olvidar las líneas.`,
    repertoire: (n) =>
      n === 1
        ? 'Tienes 1 jugada de tu repertorio para hoy. Lleva un minuto y ayuda a no olvidarla.'
        : `Tienes ${n} jugadas de tu repertorio para hoy. Llevan pocos minutos y ayudan a no olvidarlas.`,
    action: 'Abrir las tarjetas',
    final: 'Parece que los recordatorios no están ayudando ahora, así que los pausamos aquí. Vuelven solos cuando vuelvas a estudiar.',
    why: 'Recibes este correo porque los recordatorios de tu cuenta en Casa Philidor están activados.',
    unsubscribe: 'No quiero recibir más recordatorios',
  },
}

export interface StudyReminderContent {
  name: string | null
  dueCount: number
  // Null: only moves of the student's own repertoire are due.
  courseName: string | null
  reviewsLink: string
  unsubscribeLink: string
  // The last reminder of the cadence: tells the student we are pausing.
  final: boolean
}

export function studyReminderEmail(language: Language, content: StudyReminderContent) {
  const t = TEXTS[language]
  return houseEmail({
    language,
    subject: t.subject(content.dueCount),
    hello: greeting(t.hello, content.name),
    body: [content.courseName === null ? t.repertoire(content.dueCount) : t.waiting(content.dueCount, content.courseName)],
    action: { label: t.action, link: content.reviewsLink },
    after: content.final ? [t.final] : [],
    why: t.why,
    stop: { label: t.unsubscribe, link: content.unsubscribeLink },
  })
}
