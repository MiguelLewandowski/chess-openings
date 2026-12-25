import { metricsDay } from '../metrics/ProductEvent'
import { whatWasGoingOn } from './AppError'
import { houseEmail } from './HouseEmail'
import { REMINDER_TIME_ZONE } from './StudyReminder'

export const MAX_ERROR_ALERTS_PER_DAY = 5
const HOUR_MS = 60 * 60 * 1000

export interface UntoldError {
  id: string
  place: string
  firstSeenAt: Date
  // Different people, and times it happened.
  people: number
  total: number
  // When the last e-mail about it left; null for a new one.
  toldAt: Date | null
  // When it happened again after the owner said it was solved.
  returnedAt: Date | null
}

// New, or back after being solved; the same error never twice on a day.
export function needsTelling({ toldAt, returnedAt }: Pick<UntoldError, 'toldAt' | 'returnedAt'>, now: Date): boolean {
  if (!toldAt) return true
  return returnedAt !== null && returnedAt > toldAt && metricsDay(toldAt) < metricsDay(now)
}

// The first error leaves at once; the ones that follow wait for the hour and go together.
export function mayTellNow(alerts: readonly Date[], now: Date): boolean {
  const today = metricsDay(now)
  const lastHour = now.getTime() - HOUR_MS
  return alerts.every((at) => at.getTime() <= lastHour) && alerts.filter((at) => metricsDay(at) === today).length < MAX_ERROR_ALERTS_PER_DAY
}

const LISTED = 5

const momentFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: REMINDER_TIME_ZONE, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const moment = (date: Date) => momentFormat.format(date).replace(/,? /, ' às ')

const reach = ({ people, total }: UntoldError) =>
  people > 0 ? `${people} ${people === 1 ? 'pessoa' : 'pessoas'}` : `${total} ${total === 1 ? 'vez' : 'vezes'}`

const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

const since = (error: UntoldError) => (error.toldAt && error.returnedAt ? `voltou em ${moment(error.returnedAt)}` : `desde ${moment(error.firstSeenAt)}`)

// One failure usually shows in several calls of the same page: they are one line of the e-mail.
function linesByActivity(errors: readonly UntoldError[]): string[] {
  const groups = new Map<string, UntoldError[]>()
  for (const error of errors) {
    const doing = whatWasGoingOn(error.place)
    groups.set(doing, [...(groups.get(doing) ?? []), error])
  }
  const listed = [...groups].slice(0, LISTED)
  const lines = listed.map(([doing, group]) => {
    const [first] = [...group].sort((a, b) => a.firstSeenAt.getTime() - b.firstSeenAt.getTime())
    return group.length === 1 ? `${capital(doing)}: ${reach(first)}, ${since(first)}.` : `${capital(doing)}: ${group.length} erros, desde ${moment(first.firstSeenAt)}.`
  })
  const left = errors.length - listed.reduce((sum, [, group]) => sum + group.length, 0)
  return left > 0 ? [...lines, `E mais ${left} na lista.`] : lines
}

export function errorAlertEmail(errors: readonly UntoldError[], errorsPage: string) {
  const [first] = errors
  const doing = whatWasGoingOn(first.place)
  const alone = errors.length === 1

  return houseEmail({
    language: 'pt',
    subject: alone ? `Algo quebrou no site: ${doing}` : `${errors.length} coisas quebraram no site`,
    hello: 'Olá,',
    body: alone
      ? [
          first.toldAt ? `Um erro que você marcou como resolvido voltou, para quem estava ${doing}.` : `Algo quebrou para quem estava ${doing}.`,
          `Até agora: ${reach(first)}, ${since(first)}.`,
          `Onde: ${first.place}`,
        ]
      : linesByActivity(errors),
    action: { label: 'Ver os erros', link: errorsPage },
    why: `A casa avisa uma vez quando algo novo quebra, no máximo ${MAX_ERROR_ALERTS_PER_DAY} e-mails por dia.`,
  })
}
