import { dayIsOver } from '@chess-openings/domain'
import type { Messages } from '@/i18n/messages'
import { format, formatDate, formatDay, formatNumber, plural, type DateOptions } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import { formatMoney } from '@/lib/money'
import { canRetry, isMoving, moneyBackStep, nextTell, type AdminCheckout, type Arrival, type Presale } from '@/lib/money-back'
import { CallOff, RetryReturns } from './MoneyBack'
import { TellBuyers } from './TellBuyers'
import { Following } from './use-answer'

const PAID_ON: DateOptions = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo' }

interface Props {
  checkout: AdminCheckout
  nameOf: (course: string) => string
  t: Messages
  locale: Locale
  cardClass: string
  headingClass: string
}

// What the house sold itself and still owes: a course being made, or the money.
export function HouseSales({ checkout, nameOf, t, locale, cardClass, headingClass }: Props) {
  const { presales, returns, unfinished } = checkout
  const text = t.checkoutAdmin
  const now = new Date()
  const tally = (template: string, { count, total }: Presale['waiting'], currency: string) =>
    format(template, { count: formatNumber(locale, count), total: formatMoney(locale, total, currency) })

  return (
    <>
      {presales.length > 0 && (
        <section className={cardClass}>
          <h2 className={headingClass}>{text.presales.title}</h2>
          <ul className="mt-3 divide-y divide-border-subtle">
            {presales.map(({ course, currency, arrivesOn, calledOffAt, arrival, waiting, returned, notReturned }) => (
              <li key={course} className="space-y-1 py-4 text-body text-ink-800 last:pb-0">
                <h3 className="font-semibold text-ink-900">{nameOf(course)}</h3>
                {arrival ? (
                  <ArrivalNotice course={course} arrival={arrival} text={text.arrival} locale={locale} />
                ) : calledOffAt ? (
                  <>
                    <p>{text.presales.calledOff}</p>
                    {notReturned.count > 0 && isMoving(checkout) && (
                      <Following
                        text={format(text.presales.progress, { returned: formatNumber(locale, returned.count), count: formatNumber(locale, returned.count + notReturned.count) })}
                      />
                    )}
                    {returned.count > 0 && <p>{tally(text.presales.returned, returned, currency)}</p>}
                    {notReturned.count > 0 && <p className="font-semibold text-danger">{tally(text.presales.notReturned, notReturned, currency)}</p>}
                  </>
                ) : (
                  <>
                    {arrivesOn && (
                      <p className={dayIsOver(arrivesOn, now) ? 'text-danger' : undefined}>
                        {format(dayIsOver(arrivesOn, now) ? text.presales.late : text.presales.arrives, { date: formatDay(locale, arrivesOn) })}
                      </p>
                    )}
                    <p>{waiting.count === 0 ? text.presales.none : plural(locale, waiting.count, text.presales.waiting, { total: formatMoney(locale, waiting.total, currency) })}</p>
                    {waiting.count > 0 && <p className="font-semibold text-ink-900">{text.presales.keep}</p>}
                    <CallOff course={course} waiting={waiting} currency={currency} />
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {returns.length > 0 && (
        <section id="devolucoes" className={`${cardClass} scroll-mt-24`}>
          <h2 className={headingClass}>{text.back.title}</h2>
          {unfinished > 0 && <p className="mt-1 text-body font-semibold text-danger">{plural(locale, unfinished, text.back.unfinished)}</p>}
          {canRetry(checkout) && <RetryReturns />}
          <ul className="mt-3 divide-y divide-border-subtle">
            {returns.map((back) => {
              const step = moneyBackStep(back)
              return (
                <li key={back.paymentId} className="py-4 last:pb-0">
                  <h3 className="text-body font-semibold text-ink-900">{nameOf(back.course)}</h3>
                  <p className="text-body text-ink-800">
                    {format(text.back.row, { amount: formatMoney(locale, back.amount, back.currency), date: formatDate(locale, back.paidAt, PAID_ON) })}
                  </p>
                  <p className="text-body text-ink-800">{text.back.reasons[step === 'disputed' ? 'DISPUTED' : (back.returnReason ?? 'BY_HAND')]}</p>
                  <p className={`text-body font-semibold ${step === 'done' ? 'text-success-strong' : 'text-danger'}`}>
                    {format(text.back.steps[step], { problem: back.returnProblem ?? text.back.noProblem })}
                  </p>
                  <p className="text-caption text-ink-600 [overflow-wrap:anywhere]">{format(text.back.payment, { id: back.paymentId })}</p>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}

// The course arrived: who was told, who was not, and the button that tells them.
function ArrivalNotice({ course, arrival, text, locale }: { course: string; arrival: Arrival; text: Messages['checkoutAdmin']['arrival']; locale: Locale }) {
  const { ready, toTell, sending, failed, unsure, told } = arrival
  const next = nextTell(arrival)
  if (!ready && toTell + sending + failed + unsure > 0) return <p>{text.notReady}</p>
  if (sending > 0) return <Following text={format(text.progress, { told: formatNumber(locale, told), count: formatNumber(locale, told + sending) })} />
  return (
    <>
      {toTell > 0 && <p>{plural(locale, toTell, text.toTell)}</p>}
      {(told > 0 || toTell > 0) && <p>{told === 0 ? text.nobodyTold : plural(locale, told, text.told)}</p>}
      {failed > 0 && <p className="text-danger">{plural(locale, failed, text.failed)}</p>}
      {unsure > 0 && <p className="text-danger">{plural(locale, unsure, text.unsure)}</p>}
      {next && <TellBuyers key={next.step} course={course} {...next} />}
    </>
  )
}
