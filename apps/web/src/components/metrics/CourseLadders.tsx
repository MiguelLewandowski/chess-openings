import type { CourseLadder, CourseLadderStepKey } from '@chess-openings/domain'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { format, formatNumber, plural } from '@/i18n/format'
import { cn } from '@/lib/cn'

type Text = Messages['admin']['ladder']

// Seven numbers in a row on a wide page, a list on a phone. Only the step that loses the most is
// marked, and a sentence says what happens there.
function Ladder({ ladder, text, sources, locale }: { ladder: CourseLadder; text: Text; sources: Messages['admin']['metrics']['sources']; locale: Locale }) {
  const { steps, worst, enough, refunds, places } = ladder
  const n = (value: number) => formatNumber(locale, value)
  const withFree = steps.some((step) => step.key === 'finishedFree')
  const lost = (key: CourseLadderStepKey) => (key === 'touchedBuy' && !withFree ? text.lost.touchedBuyClosed : key === 'viewed' ? '' : text.lost[key])
  return (
    <article className="space-y-4 px-5 py-5 sm:px-7">
      <h3 className="font-display text-body font-semibold text-ink-900">{ladder.name}</h3>
      <ol className="divide-y divide-border-subtle @4xl:flex @4xl:gap-3 @4xl:divide-y-0">
        {steps.map(({ key, count, rateFromPrevious }) => (
          <li
            key={key}
            className={cn(
              'grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-2 @4xl:flex @4xl:flex-1 @4xl:basis-0 @4xl:flex-col @4xl:justify-start @4xl:gap-1 @4xl:border-t-2 @4xl:py-3',
              key === worst ? 'border-warning-strong max-@4xl:-mx-3 max-@4xl:rounded-[6px] max-@4xl:bg-warning-soft max-@4xl:px-3' : '@4xl:border-border-default',
            )}
          >
            <span className="text-caption leading-snug text-ink-800 @4xl:order-2">{text.steps[key]}</span>
            <span className="text-right font-display text-sub font-semibold leading-none text-ink-900 @4xl:order-1 @4xl:text-title">{n(count)}</span>
            {rateFromPrevious !== null && (
              <span className="col-span-2 text-caption leading-snug text-ink-600 @4xl:order-3">
                {format(text.ofPrevious, { rate: formatNumber(locale, rateFromPrevious, { style: 'percent', maximumFractionDigits: 0 }) })}
              </span>
            )}
            {key === 'bought' && refunds > 0 && <span className="col-span-2 text-caption leading-snug text-ink-600 @4xl:order-4">{plural(locale, refunds, text.refunds)}</span>}
          </li>
        ))}
      </ol>
      <div className="space-y-1 text-body text-ink-800">
        {!enough ? <p>{text.tooFew}</p> : worst && <p className="font-semibold text-ink-900">{format(text.worst, { step: lost(worst) })}</p>}
        {places.length > 0 && <p className="text-caption text-ink-700">{format(text.places, { list: places.map((row) => `${text.place[row.place]} ${n(row.people)}`).join(', ') })}</p>}
        {ladder.sources.length > 0 && (
          <p className="text-caption text-ink-700">{format(text.sources, { list: ladder.sources.map((row) => `${sources[row.source]} ${n(row.visitors)}`).join(', ') })}</p>
        )}
      </div>
    </article>
  )
}

/** From interest to purchase: one ladder per course on sale. */
export function CourseLadders({ ladders, t, locale }: { ladders: CourseLadder[]; t: Messages['admin']; locale: Locale }) {
  const text = t.ladder
  return (
    <section aria-labelledby="interesse" className="space-y-3">
      <h2 id="interesse" className="font-display text-sub font-semibold text-ink-900">{text.title}</h2>
      <p className="max-w-2xl text-caption text-ink-600">{ladders.length > 0 ? text.note : text.empty}</p>
      {ladders.length > 0 && (
        <div className="divide-y divide-border-default rounded-[14px] border border-border-default bg-surface-card shadow-sm">
          {ladders.map((ladder) => (
            <Ladder key={ladder.course} ladder={ladder} text={text} sources={t.metrics.sources} locale={locale} />
          ))}
        </div>
      )}
    </section>
  )
}
